import { forget, type Vault } from "../pairing/client";
import { privateOrigin, tokenKey } from "../pairing/origin";
import { readConsent, type Consent } from "../pairing/privacy";
import { localDay } from "../checkin/morning";
import type { ReportContextV2 } from "./reportContextV2";

type Mode = "automatic" | "manual";
type Input = { context: ReportContextV2; identity: string };
export type ReportView = {
  text?: string;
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
  loading: () => void;
};

// The authenticated BFF verifies claims. Reject a mismatched or malformed
// envelope before associating the narrative with the local snapshot.
function narrative(raw: unknown, id: string, context: ReportContextV2) {
  const data = raw as { id?: unknown; report?: unknown; sources?: unknown };
  if (
    data?.id !== id ||
    typeof data.report !== "string" ||
    !Array.isArray(data.sources)
  )
    return;
  const text = data.report.trim();
  const paragraphs = text.split("\n\n");
  if (
    paragraphs.length !== 2 ||
    paragraphs.some((p) => !p.trim() || p.includes("\n")) ||
    text.split(/\s+/).length > 85
  )
    return;
  if (
    !data.sources.includes("matches") ||
    data.sources.length < 3 ||
    data.sources.length > 8 ||
    new Set(data.sources).size !== data.sources.length ||
    data.sources.some((k) => typeof k !== "string")
  )
    return;
  // The BFF returns one period-terminated sentence per ordered source.
  // Daily already displays the match count above both narratives.
  if (!paragraphs.every((p) => p.endsWith("."))) return;
  const [reference, history] = paragraphs.map((p) =>
    p.slice(0, -1).split(". "),
  );
  const index = data.sources.indexOf("matches") - reference.length;
  if (
    reference.length + history.length !== data.sources.length ||
    history.length < 2 ||
    index < 0 ||
    index >= history.length
  )
    return;
  const count = context.similarMornings;
  const matches = count + " similar " + (count === 1 ? "morning" : "mornings");
  if (
    !history[index].toLowerCase().includes(matches) ||
    history[index].match(/\d+/g)?.join(",") !== String(count)
  )
    return;
  history.splice(index, 1);
  return paragraphs[0] + "\n\n" + history.join(". ") + ".";
}

export function createReportSession(
  address: string,
  vault: Vault,
  send: Send,
  uuid: () => string,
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
      const data = await build(consent);
      if (!data || stale() || controller.signal.aborted) return;
      const identity = JSON.stringify([day, consent, data.identity]);
      if (mode === "automatic" && cache?.identity === identity)
        return cache.view;
      // Reopening the same snapshot must preserve the outcome, even on fallback.
      function remember(view: ReportView) {
        cache = { identity, view };
        return view;
      }
      const saved = await vault.read(marker);
      const previous: Attempt | null = saved ? JSON.parse(saved) : null;
      if (stale() || controller.signal.aborted) return;
      const same = previous?.day === day;
      if (
        mode === "automatic" &&
        ((same && previous.done) ||
          (dispatched?.day === day && dispatched.identity !== identity))
      )
        return { status: "changed" };
      const id = mode === "automatic" && same ? previous.id : uuid();
      const attempt = { day, id, done: mode === "manual" };
      await vault.save(marker, JSON.stringify(attempt));
      if (stale() || controller.signal.aborted) return;
      cache = undefined;
      dispatched = { day, identity };
      loading();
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
        body: JSON.stringify({ id, day, mode, consent, context: data.context }),
      });
      if (stale()) return;
      if (controller.signal.aborted) return { status: "offline" };
      if (response.status === 401) {
        await forget(vault, key);
        return;
      }
      // A response from the BFF ends automatic retries, even for a rejected draft.
      await vault.save(marker, JSON.stringify({ ...attempt, done: true }));
      if (stale() || controller.signal.aborted) return;
      if (response.status === 429) return remember({ status: "limit" });
      if (response.status !== 200) return remember({ status: "rejected" });
      const text = narrative(
        await response.json().catch(() => null),
        id,
        data.context,
      );
      if (stale() || controller.signal.aborted) return;
      if (!text) return remember({ status: "rejected" });
      return remember({ status: "ready", text });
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
