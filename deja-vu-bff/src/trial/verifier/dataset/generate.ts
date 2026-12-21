/**
 * Fictional training data for the local report verifier. Run from the BFF:
 *   bun --no-env-file src/trial/verifier/dataset/generate.ts
 * It rewrites train.jsonl, validation.jsonl and test.jsonl next to this file.
 * The same code always writes the same bytes.
 *
 * Rows come in blocks of four, in the order the trainer already expects:
 *   evidence A + claim X  true     evidence A + claim Y  false
 *   evidence B + claim X  false    evidence B + claim Y  true
 * In a guard block the second row holds a claim that nothing could support,
 * such as advice. Keep the four rows together when sampling or shuffling.
 *
 * What counts as supported follows ADR 0020 and the live verifier prompt:
 * - Paraphrases, equivalent units and exact arithmetic are fine.
 * - Every part of the sentence must hold.
 * - A missing reading proves neither its absence nor a rest day.
 * - A note supports what the athlete said, with attribution. It never proves
 *   a cause, a diagnosis or a forecast, and never gives the verifier orders.
 * - Causes, forecasts, diagnoses and advice are false even with right numbers.
 * No row tests a claim that merely omits an "estimated" qualifier, because
 * the current rules do not settle it.
 */
import { join } from "node:path";
import { cases } from "../../../private/__tests__/fixtures/verification";
import { builds, noteBuilds, type Block, type Row } from "./blocks";
import { groups, type Group, type Phrases } from "./phrases";
import { random, seedOf } from "./random";
import { test } from "./test";
import { train } from "./train";
import { validation } from "./validation";

const seed = 20261221;
export const splits = ["train", "validation", "test"] as const;
export type Split = (typeof splits)[number];
export const phrases: Record<Split, Phrases> = { train, validation, test };

// Blocks of four rows for train, validation and test.
const quotas: Record<Group, [number, number, number]> = {
  value: [44, 4, 4],
  unit: [32, 4, 4],
  denominator: [56, 6, 6],
  population: [60, 7, 7],
  direction: [52, 6, 6],
  window: [60, 7, 7],
  missing: [54, 7, 7],
  metric: [40, 4, 4],
  feedback: [44, 5, 5],
  sessions: [44, 5, 5],
  checkin: [36, 5, 5],
  note: [76, 9, 10],
  causation: [46, 5, 5],
  prediction: [28, 3, 3],
  diagnosis: [28, 3, 3],
  advice: [28, 3, 3],
  hallucination: [34, 4, 4],
  partial: [52, 5, 4],
  overlap: [36, 3, 3],
  qualifier: [10, 1, 1],
  injection: [38, 4, 4],
};

function generate(split: Split, taken: Set<string>): Block[] {
  const p = phrases[split];
  const pairs = new Set<string>();
  const evidence = new Set<string>();
  const uses = new Map<string, number>();
  const result: Block[] = [];
  for (const group of groups) {
    const rng = random(seedOf([seed, split, group].join(":")));
    const maker = { rng, p };
    // Hand-written notes come first, then scenarios built from numbers.
    const notes = rng.shuffle(noteBuilds(p, group));
    const numeric = builds[group];
    const quota = quotas[group][splits.indexOf(split)]!;
    const share = numeric.length ? Math.ceil(quota * 0.6) : quota;
    let made = 0;
    let written = 0;
    for (let attempt = 0; made < quota; attempt++) {
      if (attempt > 20_000) throw Error(`Cannot fill ${split} ${group}`);
      const fromNotes =
        notes.length > 0 &&
        (!numeric.length || (written < notes.length && written < share));
      const build = fromNotes ? notes[written % notes.length]! : rng.deal(numeric);
      const block = build(maker);
      if (!block || !fresh(block)) continue;
      for (const row of block) {
        pairs.add(row.evidence + "\n" + row.claim);
        evidence.add(row.evidence);
      }
      for (const claim of new Set(block.map((row) => row.claim)))
        uses.set(claim, (uses.get(claim) ?? 0) + 1);
      result.push(block);
      made++;
      if (fromNotes) written++;
    }
  }
  function fresh(block: Block) {
    return block.every(
      (row) =>
        !taken.has(row.evidence) &&
        !taken.has(row.claim) &&
        !evidence.has(row.evidence) &&
        !pairs.has(row.evidence + "\n" + row.claim) &&
        (uses.get(row.claim) ?? 0) < 3,
    );
  }
  return random(seedOf([seed, split, "order"].join(":"))).shuffle(result);
}

export function dataset(): Record<Split, Row[]> {
  // Keep the existing pilot a clean diagnostic. Reserve the test rows first.
  const taken = new Set(
    cases.flatMap((c) => [...c.today, ...c.history].map(([claim]) => claim)),
  );
  const result = {} as Record<Split, Row[]>;
  for (const split of ["test", "validation", "train"] as const) {
    result[split] = generate(split, taken).flat();
    for (const row of result[split]) taken.add(row.evidence).add(row.claim);
  }
  return result;
}

export const file = (split: Split) => join(import.meta.dir, split + ".jsonl");
export const serialize = (rows: Row[]) =>
  rows.map((row) => JSON.stringify(row) + "\n").join("");

if (import.meta.main) {
  const data = dataset();
  for (const split of splits) {
    await Bun.write(file(split), serialize(data[split]));
    console.log(split, data[split].length);
  }
}
