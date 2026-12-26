import * as original from "./cases";

export function score(
  batch: number[][],
  fixture: {
    pool: readonly string[];
    queries: readonly string[];
    cases: readonly unknown[];
  } = original,
) {
  const { cases, pool, queries } = fixture;
  const size = batch[0]?.length;
  if (!size || batch.length !== pool.length + queries.length)
    throw Error("Incomplete batch");
  const unit = batch.map((vector) => {
    const norm = Math.hypot(...vector);
    if (vector.length !== size || !Number.isFinite(norm) || !norm)
      throw Error("Invalid vector");
    return vector.map((x) => x / norm);
  });
  const memories = unit.slice(0, pool.length);
  return unit.slice(pool.length).map((query, i) => {
    const ranked = memories
      .map((memory, index) => ({
        index,
        similarity: memory.reduce((sum, x, j) => sum + x * query[j], 0),
      }))
      .sort((a, b) => b.similarity - a.similarity);
    const top = ranked[0];
    const nearest = { index: top.index, cosine: +top.similarity.toFixed(4) };
    if (i >= cases.length) return nearest;
    // Count ties against the target, independent of fixture order.
    const expected = ranked.find((row) => row.index === 2 * i)!;
    const negative = ranked.find((row) => row.index === 2 * i + 1)!;
    return {
      ...nearest,
      rank: ranked.filter((row) => row.similarity >= expected.similarity)
        .length,
      negativeAhead: negative.similarity >= expected.similarity,
    };
  });
}
