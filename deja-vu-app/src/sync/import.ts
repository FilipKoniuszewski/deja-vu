import { morningRevision } from "../checkin/store";
import { eligibleMorning, localDay, type Entry } from "../checkin/morning";
import type { Vault } from "../pairing/client";
import { privateOrigin, tokenKey } from "../pairing/origin";
import { memoryChoice, saveMemoryChoice, revokeMemory } from "./permission";
import { historicalEdit, type morningSync } from "./store";

type Read = (day: string) => Promise<Entry | null>;
type Queue = ReturnType<typeof morningSync>;
type Send = (url: string, init: RequestInit) => Promise<{ status: number }>;

function check(signal: AbortSignal) {
  if (signal.aborted) throw Error("Interrupted");
}

// First check-in build (88aa717) only allowed saving the current local day.
// Include the preceding day for time zones west of the build machine.
async function days(
  now: Date,
  signal: AbortSignal,
  visit: (day: string, date: number) => Promise<void>,
) {
  const first = new Date(2026, 11, 12);
  const cursor = new Date(now);
  cursor.setHours(0, 0, 0, 0);
  while (cursor >= first) {
    check(signal);
    await visit(localDay(cursor), +cursor);
    cursor.setDate(cursor.getDate() - 1);
  }
  check(signal);
}

export async function countNotes(
  read: Read,
  signal: AbortSignal,
  now = new Date(),
) {
  const summary = {
    count: 0,
    empty: 0,
    skipped: 0,
    late: 0,
    invalid: 0,
    includedEdits: [] as string[],
    excludedLate: [] as string[],
  };
  await days(now, signal, async (day, date) => {
    const entry = await read(day);
    if (!entry) return;
    if (entry.status === "skipped") summary.skipped++;
    else if (!entry.note.trim()) summary.empty++;
    else if (historicalEdit(entry, day, +now)) {
      summary.count++;
      summary.includedEdits.push(day);
    } else if (Date.parse(entry.updatedAt) > new Date(date).setHours(12)) {
      summary.late++;
      summary.excludedLate.push(day);
    } else if (eligibleMorning(entry, date, +now)) summary.count++;
    else summary.invalid++;
  });
  return summary;
}

type Options = {
  address: string;
  vault: Vault;
  send: Send;
  queue: () => Promise<Queue>;
  uuid: () => string;
  signal: AbortSignal;
  live: boolean;
  progress?: (confirmed: number) => void;
};

export async function importNotes(
  options: Options,
  action: "approve" | "resume" | "withdraw",
  now = new Date(),
) {
  const { address, vault, send, uuid, signal, live } = options;
  const origin = privateOrigin(address);
  if (!origin || (!live && action !== "withdraw"))
    throw Error("Memory unavailable");
  const owner = tokenKey(origin);
  const current = await memoryChoice(vault);
  if (current && current.owner !== owner) throw Error("Different pairing");
  check(signal);
  if (action === "withdraw") await revokeMemory(vault, owner);
  if (action === "withdraw" && !current) throw Error("No active memory");
  if (!live) {
    await (await options.queue()).withdraw();
    return 0;
  }
  const revision = morningRevision();
  const token = await vault.read(owner);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) throw Error("Pair again");
  const sync = await options.queue();
  check(signal);
  if (action === "approve") {
    if (
      current ||
      (await memoryChoice(vault)) ||
      (await vault.read(owner)) !== token
    )
      throw Error("Existing choice or changed pairing");
    check(signal);
    await saveMemoryChoice(vault, {
      owner,
      scope: uuid(),
      mode: "on",
      backfill: true,
    });
  }
  const choice = await memoryChoice(vault);
  if (
    !choice ||
    choice.owner !== owner ||
    (action === "withdraw" && choice.mode !== "removing")
  )
    throw Error("Permission required");
  const removing = choice.mode === "removing";
  if (action === "approve" && removing) throw Error("Removal pending");
  if (removing) await sync.withdraw();
  else
    await days(now, signal, (day) =>
      sync.reconcile(day, +now, choice.backfill === true),
    );

  let confirmed = 0;
  while (true) {
    check(signal);
    const pending = await sync.pending(16);
    if (!pending.length) break;
    const operation = pending[0].operation;
    if (removing && operation !== "delete") throw Error("Removal pending");
    const batch = pending.filter((change) => change.operation === operation);
    const items = [];
    for (const change of batch) {
      check(signal);
      const { id, revision } = change;
      if (operation === "delete") items.push({ id, revision });
      else {
        const note = await sync.noteFor(change, choice.backfill === true);
        if (!note) throw Error("Source changed");
        items.push({ id, revision, note });
      }
    }
    const active = await memoryChoice(vault);
    if (
      active?.owner !== owner ||
      active.mode !== choice.mode ||
      active.scope !== choice.scope ||
      (await vault.read(owner)) !== token
    )
      throw Error("Permission changed");
    check(signal);
    if (operation === "upsert" && morningRevision() !== revision)
      throw Error("Source changed");
    const controller = new AbortController();
    const cancel = () => controller.abort();
    signal.addEventListener("abort", cancel);
    const timer = setTimeout(cancel, 65000);
    try {
      const response = await send(origin + "/v1/memory", {
        method: "POST",
        credentials: "omit",
        redirect: "error",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({
          scope: choice.scope,
          operation,
          items,
          ...(operation === "upsert" ? { consent: "openai-v1" } : {}),
        }),
      });
      check(controller.signal);
      if (response.status === 401) await revokeMemory(vault, owner);
      if (response.status !== 204) throw Error("Unconfirmed batch");
      for (const change of batch) {
        if (!(await sync.acknowledge(change))) throw Error("Queue changed");
      }
      if (operation === "upsert") confirmed += batch.length;
      options.progress?.(confirmed);
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
    }
  }
  if (removing) await saveMemoryChoice(vault, null);
  return confirmed;
}
