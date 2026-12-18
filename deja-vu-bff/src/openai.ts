// Standard short-context USD per million tokens, checked 2026-12-17.
// https://developers.openai.com/api/docs/pricing/
export const rates = {
  "gpt-6-luna": { input: 0.1, cached: 0.01, output: 0.5 },
  "gpt-6.1-terra": { input: 1, cached: 0.05, output: 5 },
  "gpt-6.2-sol": { input: 2, cached: 0.1, output: 10 },
} as const;
type Model = keyof typeof rates;
type Usage = {
  input_tokens: number;
  output_tokens: number;
  input_tokens_details?: { cached_tokens: number };
  output_tokens_details?: { reasoning_tokens: number };
};
export function metrics(model: Model, usage: Usage) {
  const { input_tokens: input, output_tokens: output } = usage;
  const cached = usage.input_tokens_details?.cached_tokens ?? 0;
  const reasoning = usage.output_tokens_details?.reasoning_tokens ?? 0;
  if (
    ![input, output, cached, reasoning].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    ) ||
    cached > input ||
    reasoning > output
  )
    throw new Error("Invalid token usage");
  const price = rates[model];
  const estimatedUsd =
    ((input - cached) * price.input +
      cached * price.cached +
      output * price.output) /
    1e6;
  return { input, cached, output, reasoning, estimatedUsd };
}

export type Result = {
  status: string;
  model: string;
  usage?: Usage;
  output?: { type: string; content?: { type: string; text?: string }[] }[];
};
export type Transport = (
  url: string,
  options: RequestInit,
) => Promise<Response>;

export const maxOutputTokens = 1024;

export function requestReport(
  send: Transport,
  key: string,
  model: Model,
  request: { input: string; instructions: string },
) {
  return send("https://api.openai.com/v1/responses", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(60000),
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      ...request,
      model,
      store: false,
      reasoning: { effort: "low" },
      max_output_tokens: maxOutputTokens,
    }),
  });
}

export function responseText(result: Result) {
  if (result.status !== "completed") return null;
  const parts = result.output
    ?.filter((item) => item.type === "message")
    .flatMap((item) => item.content ?? []);
  if (
    !parts?.length ||
    parts.some((p) => p.type !== "output_text" || typeof p.text !== "string")
  )
    return null;
  return parts.map((part) => part.text).join("\n");
}
