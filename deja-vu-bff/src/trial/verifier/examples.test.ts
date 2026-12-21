import { expect, test } from "bun:test";
import { contrasts, pilot } from "./examples";

test("each synthetic contrast needs both the evidence and the claim", () => {
  for (const rows of [contrasts(false), contrasts(true)]) {
    const keys = rows.map((r) => JSON.stringify([r.evidence, r.claim]));
    expect(new Set(keys).size).toBe(rows.length);
    for (let i = 0; i < rows.length; i += 4) {
      const group = rows.slice(i, i + 4);
      for (const field of ["evidence", "claim"] as const) {
        const [a, b] = [true, false].map((label) =>
          group
            .filter((r) => r.supported === label)
            .map((r) => r[field])
            .sort(),
        );
        expect(a).toHaveLength(2);
        expect(new Set(a).size).toBe(2);
        expect(a).toEqual(b);
      }
    }
  }
});

test("neither diagnostic supplies training inputs", () => {
  const train = contrasts(false);
  expect(pilot()).toHaveLength(37);
  expect(pilot().filter((r) => r.supported)).toHaveLength(18);
  for (const field of ["evidence", "claim"] as const) {
    const seen = new Set(train.map((r) => r[field]));
    for (const row of [...contrasts(true), ...pilot()]) {
      expect(row[field].length).toBeGreaterThan(0);
      expect(seen.has(row[field])).toBe(false);
    }
  }
});
