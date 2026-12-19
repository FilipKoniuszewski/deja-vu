import { expect, test } from "bun:test";
import { cases, pool, queries, unmatched } from "../cases";
import { score } from "../score";
import { embedLocal } from "../local";

const axis = (i: number): number[] => pool.map((_, j) => i === j ? 1 : 0);
const vectors = [
  ...pool.map((_, i) => axis(i)),
  ...queries.map((_, i) => axis((2 * i) % pool.length)),
];

test("all intended IDs line up and controls have no target rank", () => {
  const results = score(vectors);
  expect(results.filter(row => "rank" in row && row.rank === 1)).toHaveLength(cases.length);
  for (const control of results.slice(-unmatched.length))
    expect("rank" in control).toBe(false);
});

test("cosine normalizes magnitude and penalizes ties", () => {
  const batch = [...vectors];
  batch[1] = axis(0).map(x => x * 10);
  expect(score(batch)[0]).toMatchObject({ rank: 2, negativeAhead: true });
  batch[0] = axis(1);
  expect(score(batch)[0]).toMatchObject({ index: 1, rank: pool.length, negativeAhead: true });
});

test("reject incomplete, inconsistent or unusable embeddings", () => {
  expect(() => score(vectors.slice(1))).toThrow();
  for (const invalid of [[1], axis(-1), axis(0).fill(NaN)])
    expect(() => score([...vectors.slice(0, -1), invalid])).toThrow();
});

test("blank notes never reach Ollama", async () => {
  await expect(embedLocal(["   "])).rejects.toThrow("Empty embedding input");
});

test("fresh queries and their candidates are distinct from the original pool", async () => {
  const fresh = await import("../fresh");
  const original = new Set<string>([...pool, ...queries]);
  const all = [...fresh.pool, ...fresh.queries];
  expect(all.some(text => original.has(text))).toBe(false);
  expect(new Set(all).size).toBe(all.length);
  expect(fresh.pool.length).toBe(2 * fresh.cases.length);
  expect(fresh.queries.slice(fresh.cases.length)).toEqual(fresh.unmatched);
});

test("scoring uses the supplied pool boundary and leaves unmatched queries unranked", () => {
  const fixture = { cases: [1], pool: ["a", "b"], queries: ["c", "d"] };
  const rows = score([[1, 0], [0, 1], [1, 0], [0, 1]], fixture);
  expect(rows[0]).toMatchObject({ index: 0, rank: 1 });
  expect(rows[1]).toEqual({ index: 1, cosine: 1 });
});
