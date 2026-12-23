import { summarize } from "./summarize";
import { expect, test } from "bun:test";
import { items, numeric, payload } from "./pilot";
import { contexts } from "./contexts";
import original from "./fictional.json";

test("200 new labelled claims, no answers or label ordering in model inputs", () => {
  const seen = new Set(original.flatMap((r) => r.claims.map((c) => c.text)));
  let checked = 0;
  expect(contexts).toHaveLength(20);
  for (const [index, e] of contexts.entries()) {
    const rows = items(index);
    expect(rows).toHaveLength(10);
    expect(rows.filter((r) => r.supported)).toHaveLength(5);
    expect(rows.slice(0, 5).some((r) => !r.supported)).toBe(true);
    const sent = JSON.parse(payload(index, rows));
    expect(sent.evidence).toEqual(e);
    expect(Object.values(sent.claims)).toEqual(rows.map((r) => r.text));
    for (const row of rows) {
      expect(seen.has(row.text), row.text).toBe(false);
      seen.add(row.text);
      const result = numeric(e, row.text);
      if (result !== undefined) {
        expect(result, row.text).toBe(row.supported);
        checked++;
      }
    }
  }
  expect(checked).toBeGreaterThan(40);
});
test("unsupported grammar and absent windows defer to the model", () => {
  expect(
    numeric(contexts[0], "Weekly activity totalled 152 minutes. Take a break."),
  ).toBeUndefined();
  expect(
    numeric(contexts[10], "After 7 days, HRV was higher in 5 of 8 pairs."),
  ).toBeUndefined();
  expect(numeric(contexts[1], "You logged 6 workouts across 6 days.")).toBe(
    false,
  );
});

test("hybrid replay scores the same claims and rejects missing or repeated outputs", () => {
  const records = contexts.flatMap((_, index) =>
    [0, 5].map((start) => ({
      mode: "split",
      model: "gemma3:12b",
      ms: 1,
      index,
      answers: Object.fromEntries(
        items(index)
          .slice(start, start + 5)
          .map((r) => [r.id, !r.supported]),
      ),
    })),
  );
  const result = summarize(records);
  expect(result.model).toEqual({ fp: 100, fn: 100 });
  expect(result.hybrid.fp + result.hybrid.fn).toBe(200 - result.coverage);
  expect(result.ms).toBe(40);
  expect(() => summarize(records.slice(1))).toThrow();
  expect(() => summarize([records[1], ...records.slice(1)])).toThrow();
});
