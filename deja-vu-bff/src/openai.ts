// Standard short-context USD per million tokens, checked 2026-12-17.
// https://developers.openai.com/api/docs/pricing/
export const model = "gpt-6.2-sol";
const prices = {
  [model]: { input: 2, cached: 0.1, output: 10 },
  "gpt-5.4-nano-2026-03-17": { input: 0.2, cached: 0.02, output: 1.25 },
  "gpt-5.4-mini-2026-03-17": { input: 0.75, cached: 0.075, output: 4.5 },
};
export type Model = keyof typeof prices;
export type Prompt = {
  instructions: string;
  input: string;
  promptVersion: string;
  format: { type: "json_schema"; name: string; strict: true; schema: object };
};
type Usage = {
  input_tokens: number;
  output_tokens: number;
  input_tokens_details?: { cached_tokens: number };
  output_tokens_details?: { reasoning_tokens: number };
};
export function metrics(usage: Usage, selected: Model = model) {
  const price = prices[selected];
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
  request: Pick<Prompt, "input" | "instructions"> & {
    format?: Prompt["format"];
  },
  selected: Model = model,
  signal = AbortSignal.timeout(60000),
) {
  return send("https://api.openai.com/v1/responses", {
    method: "POST",
    redirect: "error",
    signal,
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      instructions: request.instructions,
      input: request.input,
      text: request.format ? { format: request.format } : undefined,
      model: selected,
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
