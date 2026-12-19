import { z } from "zod";
import * as original from "./cases";
import * as fresh from "./fresh";
import { score } from "./score";

export const queryInstruction = "Instruct: Given a Polish morning check-in, retrieve a previous morning note describing the same experience and preserve negation.\nQuery: ";

const dimensions = {
  "qwen3-embedding:0.6b": 1024,
  "qwen3-embedding:4b": 2560,
};

export async function embedLocal(
  input: string[],
  port = 11434,
  model: keyof typeof dimensions = "qwen3-embedding:0.6b",
) {
  const schema = z.object({
    model: z.literal(model),
    embeddings: z.array(z.array(z.number()).length(dimensions[model])),
  });
  if (!input.length || input.some(text => !text.trim())) throw Error("Empty embedding input");
  const response = await fetch(`http://127.0.0.1:${port}/api/embed`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, input, truncate: false }),
    redirect: "error",
    signal: AbortSignal.timeout(90000),
  });
  if (!response.ok) throw Error(`Ollama HTTP ${response.status}`);
  const result = schema.safeParse(await response.json());
  if (!result.success || result.data.embeddings.length !== input.length)
    throw Error("Unexpected Ollama batch");
  return result.data.embeddings;
}

if (import.meta.main) {
  const fixture = process.argv.includes("--fresh") ? fresh : original;
  const { pool, queries } = fixture;
  const model = process.argv.includes("--4b") ? "qwen3-embedding:4b" : "qwen3-embedding:0.6b";
  const port = Number(process.env.OLLAMA_PORT ?? 11434);
  const started = performance.now();
  const prefix = process.argv.includes("--instruct")
    ? queryInstruction
    : "";
  const vectors = await embedLocal([...pool, ...queries.map(q => prefix + q)], port, model);
  const ms = Math.round(performance.now() - started);
  console.log(JSON.stringify({ model, prefix, ms, scores: score(vectors, fixture) }));
}
