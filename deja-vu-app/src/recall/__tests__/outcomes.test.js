import { test, expect } from "bun:test";
import { outcomes } from "../outcomes";
const date = (n) => +new Date(2026, 2, 28 + n);
const day = (n, hrv, resting) => ({ date: date(n), hrv, resting });
const history = [
  day(0, 80, 54),
  day(1, 74, 55),
  day(3, 88, 50),
  day(7, 84, 54),
];

test("use the exact local date across daylight saving and month boundaries", () => {
  for (const [n, hrv, resting] of [
    [1, -6, 1],
    [3, 8, -4],
    [7, 4, 0],
  ]) {
    const report = outcomes([history[0]], history, date(9), n);
    expect(report.rows[0].followUp).toBe(date(n));
    expect(report.hrv).toEqual({ count: 1, mean: hrv });
    expect(report.resting).toEqual({ count: 1, mean: resting });
  }
});
test("preserve ranking and calculate each mean from complete pairs only", () => {
  const records = [
    day(0, 80, null),
    day(1, 90, 54),
    day(2, 84, 50),
    day(3, null, 48),
  ];
  const report = outcomes(
    [records[2], records[0], records[1]],
    records,
    date(10),
    1,
  );
  expect(report.rows.map((r) => r.date)).toEqual([date(2), date(0), date(1)]);
  expect(report.hrv).toEqual({ count: 2, mean: 2 });
  expect(report.resting).toEqual({ count: 2, mean: -3 });
});
test("never substitute an adjacent reading or use the reference day or later", () => {
  const report = outcomes(
    [history[0], history[1], history[2]],
    history,
    date(3),
    1,
  );
  expect(report.rows[1].hrv).toBeNull();
  expect(report.rows[2].inRange).toBe(false);
  const cutoff = outcomes([history[0]], history, date(3), 3);
  expect(cutoff.hrv).toEqual({ count: 0, mean: null });
  expect(cutoff.resting).toEqual({ count: 0, mean: null });
});
test("missing sleep on the follow-up date does not discard heart measurements", () => {
  const report = outcomes(
    [history[0]],
    [history[0], { ...history[1], minutes: null }],
    date(5),
    1,
  );
  expect(report.rows[0].hrv).toEqual({ before: 80, after: 74, change: -6 });
});
