import {
  metrics,
  maxOutputTokens,
  requestReport,
  responseText,
  type Result,
  type Transport,
} from "../openai";
import type { Limits, Attempt } from "./limits";
import type { PrivateStore } from "./store";

const model = "gpt-6.2-sol";
export type Provider = { send: Transport; key: string; limits: Limits };
type Draft = { instructions: string; input: string; promptVersion: string };

export async function generate(
  store: PrivateStore,
  provider: Provider,
  attempt: Attempt,
  draft: Draft,
) {
  const { input, instructions, promptVersion } = draft;
  if (!provider.key.trim()) return { error: "unavailable" } as const;
  // Reserve a conservative byte-based estimate including framing and the full output cap.
  const estimate = metrics(model, {
    input_tokens:
      Buffer.byteLength(input) + Buffer.byteLength(instructions) + 512,
    output_tokens: maxOutputTokens,
  });
  const hold = store.reserve(
    attempt,
    provider.limits,
    Math.ceil(estimate.estimatedUsd * 1e9),
  );
  if (typeof hold === "string") return { error: hold } as const;
  const start = performance.now();
  try {
    const response = await requestReport(provider.send, provider.key, model, {
      input,
      instructions,
    });
    if (!response.ok) return { error: "unavailable" } as const;
    const result: Result = await response.json();
    if (!result.usage) return { error: "unavailable" } as const;
    const usage = metrics(model, result.usage);
    store.settle(hold.hash, {
      model,
      promptVersion,
      inputTokens: usage.input,
      cachedTokens: usage.cached,
      outputTokens: usage.output,
      costNanoUsd: Math.round(usage.estimatedUsd * 1e9),
      latencyMs: Math.round(performance.now() - start),
    });
    const text = responseText(result);
    if (!text?.trim() || result.model !== model)
      return { error: "rejected" } as const;
    return { text } as const;
  } catch {
    return { error: "unavailable" } as const;
  }
}
