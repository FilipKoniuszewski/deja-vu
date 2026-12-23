// Offline replay: bun summarize.ts <pilot JSONL files...>
import { z } from "zod";
import { contexts } from "./contexts";
import { items, numeric } from "./pilot";

const row = z.object({
  index: z.number().int().min(0).lt(contexts.length),
  mode: z.enum(["base", "examples", "split", "mini"]),
  model: z.string(),
  ms: z.number().nonnegative(),
  usage: z.object({ estimatedUsd: z.number().nonnegative() }).optional(),
  answers: z.record(z.boolean()),
});

export function summarize(records: unknown[]) {
  const calls = records.map((record) => row.parse(record));
  const mode = calls[0]?.mode;
  const size = mode === "split" ? 5 : 10;
  if (calls.length * size !== contexts.length * 10)
    throw Error("Incomplete pilot");
  let ms = 0,
    usd = 0,
    coverage = 0;
  const model = { fp: 0, fn: 0 },
    hybrid = { fp: 0, fn: 0 };
  const mistakes = [];
  for (const [i, call] of calls.entries()) {
    const index = Math.floor((i * size) / 10);
    if (
      call.index !== index ||
      call.mode !== mode ||
      call.model !== calls[0].model
    )
      throw Error("Unexpected call order or model");
    ms += call.ms;
    usd += call.usage?.estimatedUsd ?? 0;
    const offset = (i * size) % 10;
    if (Object.keys(call.answers).length !== size)
      throw Error("Unexpected answer count");
    for (const item of items(index).slice(offset, offset + size)) {
      const answer = call.answers[item.id];
      if (typeof answer !== "boolean") throw Error("Missing claim");
      const checked = numeric(contexts[index], item.text);
      if (checked !== undefined) coverage++;
      const error = item.supported ? "fn" : "fp";
      if (answer !== item.supported) {
        model[error]++;
        mistakes.push({
          index,
          text: item.text,
          error,
          checked: checked !== undefined,
        });
      }
      if ((checked ?? answer) !== item.supported) hybrid[error]++;
    }
  }
  return { mode, model, hybrid, coverage, ms, usd, mistakes };
}

if (import.meta.main) {
  for (const path of Bun.argv.slice(2)) {
    const text = await Bun.file(path).text();
    const result = summarize(
      text
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line)),
    );
    console.log(JSON.stringify(result));
  }
}
