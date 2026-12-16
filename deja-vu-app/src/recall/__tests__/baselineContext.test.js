import { test, expect } from "bun:test";
import { baselineContext, signedPercent } from "../baselineContext";
import { outcomes, reportHistory } from "../outcomes";
import { compareMornings } from "../compare";
import { dailyPreview } from "../dailyReport";

const date = (i) => +new Date(2026, 2, 28 + i);
const morning = (i, hrv, partial = false) => ({
  date: date(i),
  minutes: 420,
  hrv,
  count: 3,
  partial,
  resting: 45,
});
const matched = (i, hrvBaseline) => ({ date: date(i), hrvBaseline });

test("a high starting value can decline while remaining above the same pre-match mean", () => {
  const history = [
    morning(0, 160),
    morning(1, 120),
    morning(3, 110),
    morning(4, 80),
  ];
  const report = outcomes(
    [matched(0, 115), matched(3, 115)],
    history,
    date(6),
    1,
  );
  expect(report.rows.map((r) => r.hrv.change)).toEqual([-40, -30]);
  expect(report.rows.map((r) => signedPercent(r.relativeHrv.after))).toEqual([
    "+4.3%",
    "−30.4%",
  ]);
  expect(baselineContext(report.rows)).toBeNull();
});

test("compute each percentage before averaging and use a separate count for eligible pairs", () => {
  const history = [
    morning(0, 100),
    morning(1, 90),
    morning(2, 200),
    morning(3, 220),
    morning(4, 120),
    morning(5, 100),
    morning(6, 130),
    morning(7, 80),
  ];
  const matches = [
    matched(0, 100),
    matched(2, 200),
    matched(4, 100),
    matched(6, null),
  ];
  const report = outcomes(matches, history, date(8), 1);
  expect(report.hrv.count).toBe(4);
  expect(baselineContext(report.rows)).toEqual({
    count: 3,
    before: 20 / 3,
    after: 0,
  });
  expect(signedPercent(-0.02)).toBe("0%");
});

test("one historical baseline is frozen for all horizons and supports the oldest match", () => {
  const history = Array.from({ length: 393 }, (_, i) => morning(-i - 1, 100));
  const find = () =>
    compareMornings(morning(0, 100), history).matches.find(
      (m) => m.date === date(-365),
    );
  // Keep only the oldest candidate eligible. Other dates still supply HRV.
  for (const row of history) if (row.date !== date(-365)) row.minutes = null;
  history[363].hrv = 140;
  history[361].hrv = 110;
  history[357].hrv = 90;
  const match = find();
  expect(match.hrvBaseline).toBe(100);
  for (const [horizon, percent] of [
    [1, 40],
    [3, 10],
    [7, -10],
  ]) {
    const report = outcomes([match], history, date(0), horizon);
    expect(report.rows[0].relativeHrv).toEqual({
      baseline: 100,
      before: 0,
      after: percent,
    });
  }
  history.slice(-14).forEach((row) => (row.partial = true));
  expect(find().hrvBaseline).toBe(100);
  history.at(-15).partial = true;
  expect(find().hrvBaseline).toBeNull();
});

test("partial and empty HRV nights cannot enter the Daily preview or comparisons, resting HR stays independent", () => {
  for (const invalid of [
    { partial: true },
    { count: 0 },
    { hrv: 0 },
    { hrv: Infinity },
    { hrv: NaN },
  ]) {
    const matches = [matched(0, 100), matched(2, 100), matched(4, 100)];
    const history = Array.from({ length: 6 }, (_, i) => morning(i, 100 - i));
    Object.assign(history[1], invalid);
    const report = outcomes(matches, history, date(6), 1);
    expect(report.rows[0].hrv).toBeNull();
    expect(report.rows[0].relativeHrv).toBeNull();
    expect(report.resting.count).toBe(3);
    expect(
      outcomes(matches, reportHistory(history), date(6), 1).hrv.count,
    ).toBe(2);
    const preview = dailyPreview(
      { search: { history, result: { matches } }, summaries: null },
      date(6),
    );
    expect(preview.averageHrv).toBeUndefined();
  }
});
