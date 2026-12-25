import type { Check, Explain } from "../history/reportChecks";
import { auditReport } from "../history/reportAudit";
import { reportSources, type ReportSources } from "./reportSources";
import { describeRatings, reportText } from "./reportSections";
import type { HistoryStore } from "../history/store";
import { forget, type Vault } from "../pairing/client";
import { privateOrigin, tokenKey } from "../pairing/origin";
import { readConsent, type Consent } from "../pairing/privacy";
import { localDay } from "../checkin/morning";
import type { ReportContextV2 } from "./reportContextV2";
import type { MemoryCheck } from "../sync/memoryCheck";

type Mode = "automatic" | "manual";
type Input = {
  context: ReportContextV2;
  identity: string;
  localDates?: ReadonlyMap<string, number>;
  followUpSources?: import("./reportSources").SourceGroup[];
};
export type ReportView = {
  sources?: ReportSources;
  text?: string;
  versionId?: string;
  unsaved?: boolean;
  restoredAt?: number;
  status: "loading" | "ready" | "changed" | "offline" | "rejected" | "limit";
};
type Send = (
  url: string,
  options: {
    redirect: "error";
    credentials: "omit";
    headers: Record<string, string>;
    signal: AbortSignal;
  } & ({ method: "GET" } | { method: "POST"; body: string }),
) => Promise<{ status: number; json(): Promise<unknown> }>;
type Attempt = { day: string; id: string; done: boolean };
type Run = {
  recorded?: (
    draft: { text: string; sources?: ReportSources },
    limited: boolean,
    signal: AbortSignal,
    explain: Explain,
  ) => Promise<{
    text: string;
    sources?: ReportSources;
    skipped?: ("training" | "recovery" | "familiar")[];
  }>;
  local?: (
    raw: unknown,
    draft: { text: string; sources?: ReportSources },
    note: string,
    signal: AbortSignal,
    explain: Explain,
  ) => Promise<{
    text: string;
    sources?: ReportSources;
    skipped?: ("training" | "recovery" | "familiar")[];
  }>;
  date: number;
  mode: Mode;
  signal: AbortSignal;
  current: () => boolean;
  build: (consent: Consent) => Promise<Input | null>;
  recall?: (
    note: string,
    exchange: (body: object) => Promise<unknown>,
    signal: AbortSignal,
  ) => Promise<
    | {
        recalled?: NonNullable<ReportContextV2["recalled"]> & {
          localDate: number;
        };
        check?: MemoryCheck;
      }
    | undefined
  >;
  loading: () => void;
};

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
  let cache: { day: string; identity: string; view: ReportView } | undefined;
  let dispatched: { day: string; identity: string } | undefined;
  let active: AbortController | undefined;
  function clear() {
    cache = undefined;
    dispatched = undefined;
    active?.abort();
  }
  async function latest(day: string) {
    const row = await storage?.()
      .then((db) => db.latest?.(day))
      .catch(() => undefined);
    return (
      row && {
        ...(row.sources && { sources: row.sources }),
        text: row.text,
        versionId: row.id,
        restoredAt: row.savedAt,
      }
    );
  }
  // Local reads only, so Daily need not wait for its comparisons. Returns
  // today's saved report, "loading" when the first one is still to be written,
  // or nothing when the local summary is the answer.
  async function peek({
    date,
    signal,
    current,
  }: Pick<Run, "date" | "signal" | "current">): Promise<
    ReportView | undefined
  > {
    const day = localDay(new Date(date));
    const stale = () =>
      signal.aborted || !current() || day !== localDay(new Date());
    if (!origin || stale()) return;
    try {
      const consent = await readConsent(origin, vault);
      const key = tokenKey(origin);
      const token = consent.reports ? await vault.read(key) : null;
      if (!token || !/^[a-f0-9]{64}$/.test(token) || stale()) return;
      if (cache?.day === day && cache.view.text) return cache.view;
      const saved = await vault.read("daily.v1." + key);
      const previous: Attempt | null = saved ? JSON.parse(saved) : null;
      if (stale()) return;
      if (previous?.day !== day) return { status: "loading" };
      const report = consent.notes ? await latest(day) : undefined;
      if (stale()) return;
      if (report) return { status: "changed", ...report };
      return previous.done ? undefined : { status: "loading" };
    } catch {
      return;
    }
  }
  async function run({
    date,
    mode,
    signal,
    current,
    build,
    loading,
    local,
    recorded,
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
        if (same && consent.notes) {
          const report = await latest(day);
          if (stopped()) return;
          if (report) return { status, ...report };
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
        cache = { day, identity, view };
        return view;
      }
      if (
        mode === "automatic" &&
        ((same && previous.done) ||
          (dispatched?.day === day && dispatched.identity !== identity))
      )
        return await fallback("changed");
      loading();
      // Probe only for a new report, before reserving an attempt or sending context.
      const probe = new AbortController();
      const stopProbe = () => probe.abort();
      controller.signal.addEventListener("abort", stopProbe);
      const deadline = setTimeout(stopProbe, 3000);
      try {
        const response = await send(origin + "/v1/device", {
          method: "GET",
          redirect: "error",
          credentials: "omit",
          signal: probe.signal,
          headers: { Authorization: "Bearer " + token },
        }).catch(() => null);
        if (stopped()) return;
        if (response?.status === 401) {
          await forget(vault, key);
          return;
        }
        if (probe.signal.aborted || response?.status !== 204)
          return await fallback("offline");
      } finally {
        clearTimeout(deadline);
        controller.signal.removeEventListener("abort", stopProbe);
      }
      const id = mode === "automatic" && same ? previous.id : uuid();
      const attempt = { day, id, done: mode === "manual" };
      await vault.save(marker, JSON.stringify(attempt));
      if (stale() || controller.signal.aborted) return;
      cache = undefined;
      dispatched = { day, identity };
      const note = data.context.reference.note;
      let context = data.context;
      const dates = new Map(data.localDates);
      let check: MemoryCheck | undefined;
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
          const found = await Promise.race([
            recall(note, exchange, child.signal),
            interrupted,
          ]);
          // A search cut off by its time limit is recorded as failed.
          check = found
            ? found.check
            : child.signal.aborted
              ? { outcome: "failed" }
              : undefined;
          const recalled = found?.recalled;
          if (recalled && !child.signal.aborted) {
            const { localDate, ...memory } = recalled;
            dates.set("memory", localDate);
            const localMemories = data.context.localMemories?.filter(
              (m) => dates.get(m.source) !== localDate,
            );
            context = {
              ...data.context,
              recalled: memory,
              localMemories: localMemories?.length ? localMemories : undefined,
            };
          }
        } catch {
          // The ordinary report remains available without the index.
          check = { outcome: "failed" };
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
          "X-Report-Format": "focus-v2",
          ...(local && { "X-Report-Sections": "1" }),
          ...(local && consent.notes && note ? { "X-Local-Search": "1" } : {}),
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
      let text = reportText(body, id, context, dates, date);
      if (stale() || controller.signal.aborted) return;
      if (!text) return await failure("rejected");
      let sources = reportSources(
        context,
        dates,
        date,
        text,
        data.followUpSources,
      );
      const original = text;
      text = describeRatings(text, context.training);
      let localStatus: Parameters<typeof auditReport>[4];
      const checks: Check[] = [];
      const explain: Explain = (code, count) => {
        checks.push({ code, count });
      };
      if (text !== original) explain("split");
      const useNotes = consent.notes && note;
      if (useNotes ? local : recorded) {
        clearTimeout(timer);
        const child = new AbortController();
        const abort = () => child.abort();
        controller.signal.addEventListener("abort", abort);
        try {
          const limited =
            !!body &&
            typeof body === "object" &&
            "limited" in body &&
            body.limited === true;
          const task =
            useNotes && local
              ? local(body, { text, sources }, useNotes, child.signal, explain)
              : recorded?.({ text, sources }, limited, child.signal, explain);
          const result = await Promise.race([
            task?.catch(() => undefined),
            new Promise<undefined>((resolve) => {
              timer = setTimeout(() => resolve(undefined), 3000);
            }),
          ]);
          if (stopped()) return;
          localStatus = result
            ? { skipped: result.skipped, checks }
            : {
                failed: true,
                checks: [
                  ...checks.filter((c) => c.code === "split"),
                  { code: "interrupted" },
                ],
              };
          if (result) ({ text, sources } = result);
        } finally {
          controller.signal.removeEventListener("abort", abort);
          child.abort();
        }
      }
      const ready = {
        status: "ready" as const,
        text,
        ...(sources && { sources }),
      };
      if (!storage) return remember(ready);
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
            {
              id,
              day,
              text,
              savedAt: Date.now(),
              model,
              promptVersion,
              audit: auditReport(body, context, original, text, localStatus),
              ...(sources && { sources }),
              ...(check && { memory: check }),
            },
            data.context,
          );
          if (stale() || controller.signal.aborted) return;
          return remember({ ...ready, versionId: id });
        } catch {
          if (stale() || controller.signal.aborted) return;
        }
      }
      return remember({ ...ready, unsaved: true });
    } catch {
      if (!stale() && active === controller) return { status: "offline" };
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
      if (active === controller) active = undefined;
    }
  }
  return { run, peek, clear };
}
