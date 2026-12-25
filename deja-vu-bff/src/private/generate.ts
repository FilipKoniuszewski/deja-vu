import {
  metrics,
  model,
  maxOutputTokens,
  requestReport,
  responseText,
  type Model,
  type Prompt,
  type Result,
  type Transport,
} from "../openai";
import type { Limits, Attempt } from "./limits";
import type { PrivateStore } from "./store";
import {
  draftEvidence,
  focusOptions,
  verifyPrompt,
  writePrompt,
  decisions,
  selectSentences,
  sectionDecisions,
} from "./structured";
import type { evidence } from "./writer";

export type Provider = { send: Transport; key: string; limits: Limits };
export const verifier = "gpt-5.4-mini-2026-03-17";

export function estimate(prompt: Prompt, selected: Model) {
  return Math.ceil(
    metrics(
      {
        input_tokens: Buffer.byteLength(JSON.stringify(prompt)) + 512,
        output_tokens: maxOutputTokens,
      },
      selected,
    ).estimatedUsd * 1e9,
  );
}

export async function generate(
  store: PrivateStore,
  provider: Provider,
  attempt: Attempt,
  facts: ReturnType<typeof evidence>,
  token: string,
  signal: AbortSignal,
  allowLimited = false,
  search = false,
  independent = false,
) {
  if (!provider.key.trim()) return { error: "unavailable" } as const;
  const current = () => !signal.aborted && store.accepts(token);
  if (!current()) return { error: "access" } as const;
  if (!focusOptions(facts).length) return { error: "rejected" } as const;
  const writer = writePrompt(facts, allowLimited, search, independent);
  const hold = store.reserve(attempt, provider.limits, estimate(writer, model));
  if (typeof hold === "string") return { error: hold } as const;
  const deadline = AbortSignal.timeout(60000);
  async function call(prompt: Prompt, selected: Model) {
    const start = performance.now();
    const response = await requestReport(
      provider.send,
      provider.key,
      prompt,
      selected,
      AbortSignal.any([signal, deadline]),
    );
    if (!response.ok) throw Error("Provider unavailable");
    const result: Result = await response.json();
    if (!result.usage) throw Error("Unknown usage");
    const usage = metrics(result.usage, selected);
    const row = {
      model: selected,
      promptVersion: prompt.promptVersion,
      inputTokens: usage.input,
      cachedTokens: usage.cached,
      outputTokens: usage.output,
      costNanoUsd: Math.round(usage.estimatedUsd * 1e9),
      latencyMs: Math.round(performance.now() - start),
    };
    return {
      row,
      text: result.model === selected ? responseText(result) : null,
    };
  }
  function reject(prompt: Prompt, reason: string) {
    store.recordFinding({ promptVersion: prompt.promptVersion, reason });
    return { error: "rejected" } as const;
  }
  try {
    const first = await call(writer, model);
    const draft =
      first.text && current()
        ? draftEvidence(first.text, facts, allowLimited, search, independent)
        : null;
    const items = draft?.items;
    const judge = draft
      ? verifyPrompt(draft.facts, draft.items, independent)
      : null;
    const blocked = store.settle(
      hold.hash,
      first.row,
      judge
        ? {
            day: attempt.day,
            limits: provider.limits,
            estimate: estimate(judge, verifier),
          }
        : undefined,
    );
    if (blocked) return { error: blocked } as const;
    if (!current()) return { error: "access" } as const;
    if (!draft || !items || !judge) return reject(writer, "writer-output");
    const second = await call(judge, verifier);
    store.settle(hold.hash, second.row);
    if (!current()) return { error: "access" } as const;
    const map = second.text ? decisions(second.text, items) : null;
    const selected = map && selectSentences(items, map, draft.facts);
    if (!selected) return reject(judge, "verifier-output");
    for (const finding of selected.removed)
      store.recordFinding({
        promptVersion: judge.promptVersion,
        severity: "warning",
        ...finding,
        section: finding.section === "context" ? "today" : "history",
      });
    // Only an explicit abstention may survive with just a verified context.
    // Never reinterpret a failed historical claim as an abstention.
    if (draft.limited ? selected.kept.context.length !== 1 : !selected.usable)
      return reject(judge, "empty-section");
    return {
      trace: independent
        ? sectionDecisions(facts, items, selected.kept, selected.removed)
        : undefined,
      limited: draft.limited,
      search: draft.search,
      kept: selected.kept,
      source: draft.source,
      writer: { model, promptVersion: writer.promptVersion },
    } as const;
  } catch {
    // Unknown usage leaves the outstanding stage reserved. Never retry here.
    return { error: "unavailable" } as const;
  }
}
