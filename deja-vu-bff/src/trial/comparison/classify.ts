// Fixed fictional inputs only. Run explicitly with "gemma" or "mini".
import { z } from "zod";
import { metrics, requestReport, responseText } from "../../openai";
const mini = "gpt-5.4-mini-2026-03-17";
const gemma = "gemma3:12b";
export function contract(ids: string[]) {
  const schema = {
    type: "object",
    properties: Object.fromEntries(ids.map((id) => [id, { type: "boolean" }])),
    required: ids,
    additionalProperties: false,
  };
  const verdicts = z
    .object(Object.fromEntries(ids.map((id) => [id, z.boolean()])))
    .strict();

  return { schema, verdicts };
}
export async function classify(
  target: "mini" | "gemma",
  instructions: string,
  text: string,
  ids: string[],
  last: boolean,
) {
  const { schema, verdicts } = contract(ids);
  if (target === "mini") {
    const key = process.env.OPENAI_API_KEY;
    if (!key) throw Error("Missing Dev API key");
    const res = await requestReport(
      fetch,
      key,
      {
        instructions,
        input: text,
        promptVersion: "fictional-1",
        format: { type: "json_schema", name: "checks", strict: true, schema },
      },
      mini,
    );
    if (!res.ok) throw Error("OpenAI HTTP " + res.status);
    const result = await res.json();
    const output = responseText(result);
    if (!output) throw Error("Incomplete response");
    return {
      model: result.model,
      usage: metrics(result.usage, mini),
      answers: verdicts.parse(JSON.parse(output)),
    };
  }
  const res = await fetch("http://127.0.0.1:11439/api/chat", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(180000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: gemma,
      stream: false,
      format: schema,
      messages: [
        { role: "system", content: instructions },
        { role: "user", content: text },
      ],
      options: { temperature: 0, seed: 42, num_ctx: 2048, num_predict: 256 },
      keep_alive: last ? 0 : "2m",
    }),
  });
  if (!res.ok) throw Error("Ollama HTTP " + res.status);
  const result = await res.json();
  if (result.done_reason !== "stop") throw Error("Incomplete response");
  return {
    model: result.model,
    answers: verdicts.parse(JSON.parse(result.message.content)),
  };
}
