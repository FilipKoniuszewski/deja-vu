import type { HistoryStore } from "../history/store";
import { forget, type Vault } from "../pairing/client";
import { privateOrigin, tokenKey } from "../pairing/origin";
import { readConsent, type Consent } from "../pairing/privacy";
import { localDay } from "../checkin/morning";
import type { ReportContextV2 } from "./reportContextV2";

type Mode = "automatic" | "manual";
type Input = { context: ReportContextV2; identity: string };
export type ReportView = {
  text?: string;
  versionId?: string;
  unsaved?: boolean;
  restoredAt?: number;
  status: "loading" | "ready" | "changed" | "offline" | "rejected" | "limit";
};
type Send = (
  url: string,
  options: {
    method: "POST";
    redirect: "error";
    credentials: "omit";
    headers: Record<string, string>;
    body: string;
    signal: AbortSignal;
  },
) => Promise<{ status: number; json(): Promise<unknown> }>;
type Attempt = { day: string; id: string; done: boolean };
type Run = {
  date: number;
  mode: Mode;
  signal: AbortSignal;
  current: () => boolean;
  build: (consent: Consent) => Promise<Input | null>;
  recall?: (
    note: string,
    exchange: (body: object) => Promise<unknown>,
    signal: AbortSignal,
  ) => Promise<ReportContextV2["recalled"]>;
  loading: () => void;
};

// The authenticated BFF verifies claims. Reject a mismatched or malformed
// envelope before associating the narrative with the local snapshot.
function narrative(raw: unknown, id: string, context: ReportContextV2) {
  const data = raw as {
    id?: unknown;
    similarMornings?: unknown;
    today?: unknown;
    history?: unknown;
  };
  if (data?.id !== id || data.similarMornings !== context.similarMornings)
    return;
  const { today, history } = data;
  if (
    !Array.isArray(today) ||
    !Array.isArray(history) ||
    !today.length ||
    !history.length ||
    today.length + history.length > 8
  )
    return;
  if (
    [...today, ...history].some(
      (s) =>
        typeof s !== "string" ||
        !s.trim() ||
        s.length > 500 ||
        /[\r\n]/.test(s),
    )
  )
    return;
  return today.join(" ") + "\n\n" + history.join(" ");
}

export function createReportSession(
  address: string,
  vault: Vault,
  send: Send,
  uuid: () => string,
  storage?: () => Promise<
    Pick<HistoryStore, "save"> & Partial<Pick<HistoryStore, "latest">>
  >,
) {
  const origin = privateOrigin(address);
  let cache: { identity: string; view: ReportView } | undefined;
  let dispatched: { day: string; identity: string } | undefined;
  let active: AbortController | undefined;
  function clear() {
    cache = undefined;
    dispatched = undefined;
    active?.abort();
  }
  async function run({
    date,
    mode,
    signal,
    current,
    build,
    loading,
    recall,
  }: Run): Promise<ReportView | undefined> {
    const day = localDay(new Date(date));
    const stale = () =>
      signal.aborted || !current() || day !== localDay(new Date());
    if (!origin || stale()) return;
    const key = tokenKey(origin);
    const marker = "daily.v1." + key;
    const controller = new AbortController();
    active?.abort();
    active = controller;
    const cancel = () => controller.abort();
    signal.addEventListener("abort", cancel);
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const consent = await readConsent(origin, vault);
      if (!consent.reports || stale()) return;
      const token = await vault.read(key);
      if (!token || !/^[a-f0-9]{64}$/.test(token) || stale()) return;
      const saved = await vault.read(marker);
      const previous: Attempt | null = saved ? JSON.parse(saved) : null;
      const same = previous?.day === day;
      const stopped = () => stale() || controller.signal.aborted;
      if (stopped()) return;
      async function fallback(
        status: ReportView["status"],
      ): Promise<ReportView | undefined> {
        if (stopped()) return;
        if (storage && same && consent.notes) {
          const row = await storage()
            .then((db) => db.latest?.(day))
            .catch(() => undefined);
          if (stopped()) return;
          if (row)
            return {
              status,
              text: row.text,
              versionId: row.id,
              restoredAt: row.savedAt,
            };
        }
        return { status };
      }
      if (mode === "automatic" && same && previous.done && !cache) {
        const restored = await fallback("changed");
        if (restored?.text || stopped()) return restored;
      }
      const data = await build(consent);
      if (stopped()) return;
      if (!data)
        return same && previous.done ? await fallback("changed") : undefined;
      const identity = JSON.stringify([day, consent, data.identity]);
      if (mode === "automatic" && cache?.identity === identity)
        return cache.view;
      function remember(view: ReportView) {
        cache = { identity, view };
        return view;
      }
      if (
        mode === "automatic" &&
        ((same && previous.done) ||
          (dispatched?.day === day && dispatched.identity !== identity))
      )
        return await fallback("changed");
      const id = mode === "automatic" && same ? previous.id : uuid();
      const attempt = { day, id, done: mode === "manual" };
      await vault.save(marker, JSON.stringify(attempt));
      if (stale() || controller.signal.aborted) return;
      cache = undefined;
      dispatched = { day, identity };
      loading();
      const note = data.context.reference.note;
      let context = data.context;
      if (recall && consent.notes && note) {
        const child = new AbortController();
        const abort = () => child.abort();
        controller.signal.addEventListener("abort", abort);
        const timeout = setTimeout(abort, 10000);
        const exchange = async (body: object) => {
          if (stale() || child.signal.aborted) throw Error("Stale recall");
          const result = await send(origin + "/v1/recall", {
            method: "POST",
            redirect: "error",
            credentials: "omit",
            signal: child.signal,
            headers: {
              "Content-Type": "application/json",
              Authorization: "Bearer " + token,
            },
            body: JSON.stringify({ ...body, consent: "openai-v1" }),
          });
          if (result.status === 401 && !child.signal.aborted) {
            controller.abort();
            if ((await vault.read(key)) === token) await forget(vault, key);
          }
          if (result.status !== 200 || stale() || child.signal.aborted)
            throw Error("Recall unavailable");
          return result.json();
        };
        try {
          const interrupted = new Promise<undefined>((resolve) =>
            child.signal.addEventListener("abort", () => resolve(undefined), {
              once: true,
            }),
          );
          const recalled = await Promise.race([
            recall(note, exchange, child.signal),
            interrupted,
          ]);
          if (recalled && !child.signal.aborted)
            context = { ...data.context, recalled };
        } catch {
          /* The ordinary report remains available without the index. */
        } finally {
          clearTimeout(timeout);
          controller.signal.removeEventListener("abort", abort);
          child.abort();
        }
        if (stale() || controller.signal.aborted) return;
      }
      timer = setTimeout(cancel, 65000);
      const response = await send(origin + "/v1/reports", {
        method: "POST",
        redirect: "error",
        credentials: "omit",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({
          id,
          day,
          mode,
          consent: { ...consent, verification: true },
          context,
        }),
      }).catch(() => null);
      if (!response && !controller.signal.aborted)
        return await fallback("offline");
      if (stale()) return;
      if (!response || controller.signal.aborted) return { status: "offline" };
      if (response.status === 401) {
        await forget(vault, key);
        return;
      }
      // A response from the BFF ends automatic retries, even for a rejected draft.
      await vault.save(marker, JSON.stringify({ ...attempt, done: true }));
      if (stale() || controller.signal.aborted) return;
      async function failure(status: "limit" | "rejected") {
        const view = await fallback(status);
        return view ? remember(view) : undefined;
      }
      if (response.status === 429) return await failure("limit");
      if (response.status !== 200) return await failure("rejected");
      const body = await response.json().catch(() => null);
      const text = narrative(body, id, data.context);
      if (stale() || controller.signal.aborted) return;
      if (!text) return await failure("rejected");
      if (!storage) return remember({ status: "ready", text });
      const { model, promptVersion } =
        (body as { writer?: { model?: unknown; promptVersion?: unknown } })
          .writer ?? {};
      const label = (value: unknown): value is string =>
        typeof value === "string" && /^[a-zA-Z0-9._-]{1,100}$/.test(value);
      if (label(model) && label(promptVersion)) {
        try {
          const db = await storage();
          if (stale() || controller.signal.aborted) return;
          await db.save(
            { id, day, text, savedAt: Date.now(), model, promptVersion },
            data.context,
          );
          if (stale() || controller.signal.aborted) return;
          return remember({ status: "ready", text, versionId: id });
        } catch {
          if (stale() || controller.signal.aborted) return;
        }
      }
      return remember({ status: "ready", text, unsaved: true });
    } catch {
      if (!stale() && active === controller) return { status: "offline" };
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
      if (active === controller) active = undefined;
    }
  }
  return { run, clear };
}
