import { eligibleMorning, localDay, type Entry } from "../checkin/morning";
import { memoryChoice } from "./permission";
import type { morningSync } from "./store";
import type { Vault } from "../pairing/client";
import { tokenKey } from "../pairing/origin";
import { readConsent } from "../pairing/privacy";
import {
  readScore,
  readVerdicts,
  type CheckedNote,
  type MemoryCheck,
} from "./memoryCheck";

type Queue = ReturnType<typeof morningSync>;
type Row = Awaited<ReturnType<Queue["indexed"]>>[number];
type Ref = Pick<Row, "id" | "revision">;
const ref = ({ id, revision }: Row): Ref => ({ id, revision });
export type Exchange = (body: object) => Promise<unknown>;
type Saved = Extract<Entry, { status: "saved" }>;
export type Found = {
  check: MemoryCheck;
  source?: { date: number; note: string; scores: Saved["scores"] };
};

/**
 * Returns the verified earlier morning, if any, and a check that explains the
 * result. Nothing comes back when permission, the note or the request changed.
 */
export async function findMemory(
  queue: Queue,
  read: (day: string) => Promise<Entry | null>,
  vault: Vault,
  origin: string,
  date: number,
  cutoff: Date,
  note: string,
  exchange: Exchange,
  signal: AbortSignal,
): Promise<Found | undefined> {
  const choice = await memoryChoice(vault);
  if (choice?.mode !== "on" || choice.owner !== tokenKey(origin)) return;
  async function permitted() {
    const active = await memoryChoice(vault);
    return (
      active?.mode === "on" &&
      active.scope === choice?.scope &&
      active.owner === choice.owner &&
      (await readConsent(origin, vault)).notes &&
      !signal.aborted
    );
  }
  const day = localDay(new Date(date));
  const rows = await queue.indexed(day);
  function window(day: string) {
    const start = +new Date(day + "T00:00:00");
    const limit = new Date(start).setHours(
      cutoff.getHours(),
      cutoff.getMinutes(),
      cutoff.getSeconds(),
      cutoff.getMilliseconds(),
    );
    return { start, limit: Math.min(limit, new Date(start).setHours(12)) };
  }
  async function resolve(row: Row) {
    const { start, limit } = window(row.day);
    const entry = await read(row.day);
    if (
      eligibleMorning(entry, start, limit) &&
      entry.note.trim() &&
      entry.recordedAt === row.recordedAt &&
      entry.updatedAt === row.updatedAt &&
      (await queue.dayFor(row.id, row.revision)) === row.day
    )
      return { date: start, note: entry.note, scores: entry.scores };
  }
  const today = rows.find((r) => r.day === day);
  const earlier = rows
    .filter(
      (r) => r.day < day && Date.parse(r.updatedAt) <= window(r.day).limit,
    )
    .slice(0, 700);
  const skip = (
    outcome: Exclude<MemoryCheck["outcome"], "verified">,
  ): Found => ({ check: { outcome } });
  if (!today) {
    // An eligible note that is missing from the index has not been uploaded yet.
    const { start, limit } = window(day);
    return skip(
      eligibleMorning(await read(day), start, limit) ? "not indexed" : "late",
    );
  }
  if ((await resolve(today))?.note !== note || !(await permitted())) return;
  if (!earlier.length) return skip("no earlier notes");
  const search = (await exchange({
    operation: "search",
    scope: choice.scope,
    current: ref(today),
    candidates: earlier.map(ref),
  })) as { candidates?: (Ref & { score?: unknown })[] } | null;
  const candidates = search?.candidates;
  if (signal.aborted) return;
  if (
    !Array.isArray(candidates) ||
    candidates.length > 5 ||
    new Set(candidates.map((r) => r.id)).size !== candidates.length
  )
    return skip("failed");
  if (!candidates.length) return skip("no candidates");
  const selected = candidates.map((c) =>
    earlier.find((r) => r.id === c.id && r.revision === c.revision),
  );
  const entries = await Promise.all(selected.map((r) => r && resolve(r)));
  if (entries.some((e) => !e) || !(await permitted())) return;
  const verdict = (await exchange({
    operation: "verify",
    current: note,
    candidates: entries.map((e) => e!.note),
  })) as { index?: unknown; verdicts?: unknown } | null;
  const judged = readVerdicts(verdict?.verdicts, selected.length);
  const checked = selected.map((r, i): CheckedNote => {
    const score = readScore(candidates[i].score);
    return {
      day: r!.day,
      ...(score !== undefined && { score }),
      ...judged?.[i],
    };
  });
  const check: MemoryCheck = { outcome: "verified", candidates: checked };
  const index = verdict?.index;
  if (typeof index !== "number" || !Number.isInteger(index) || !selected[index])
    return { check };
  if (!(await permitted()) || (await resolve(today))?.note !== note) return;
  return { check, source: await resolve(selected[index]) };
}
