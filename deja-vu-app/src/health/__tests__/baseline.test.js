import { expect, test } from "bun:test";
import { baselineBefore, changePercent } from "../baseline";
import { trendPoints, plot } from "../trends";

const days = Array.from({ length: 42 }, (_, i) => ({
  date: +new Date(2025, 2, 3 + i),
  hrv: 50,
  resting: 45,
  minutes: 420,
  partial: false,
  count: 2,
}));

test("the prior 28 local dates exclude older data, the selected day and the future", () => {
  const history = days.map((d, i) =>
    i === 0 || i >= 29 ? { ...d, hrv: 100, minutes: 500, resting: 70 } : d,
  );
  expect(baselineBefore(history, 29)).toEqual({
    hrv: 50,
    resting: 45,
    minutes: 420,
  });
  expect(baselineBefore(history, 30).hrv).toBeCloseTo(50 + 50 / 28);
});
test("minimum coverage is independent per metric and partial HRV cannot count", () => {
  const sparse = days.map((d, i) => ({
    ...d,
    hrv: i < 14 ? 50 : null,
    partial: i === 0,
    minutes: i < 14 ? 420 : null,
    resting: null,
  }));
  expect(baselineBefore(sparse, 28)).toEqual({
    hrv: null,
    minutes: 420,
    resting: null,
  });
  expect(baselineBefore(sparse, 29).minutes).toBeNull();
});
test("percentages use the unrounded mean and preserve direction", () => {
  expect(changePercent(52, 64)).toBe(-19);
  expect(changePercent(49, 45)).toBe(9);
  expect(changePercent(52, 52)).toBe(0);
  expect(changePercent(52, null)).toBeNull();
  expect(changePercent(null, 52)).toBeNull();
});
test("weekly points use only the 28 days before the first date in the bucket", () => {
  const series = days.map((d, i) => (i >= 28 ? { ...d, hrv: 90 } : d));
  const weekly = trendPoints(series, true, 28);
  expect(weekly).toHaveLength(2);
  expect(weekly[0].baseline.hrv).toBe(50);
  expect(weekly[1].baseline.hrv).toBe(60);
  expect(trendPoints(series, false, 28)[7].baseline).toEqual(
    weekly[1].baseline,
  );
});
test("the baseline fits the chart without changing the displayed observation range", () => {
  const domain = [45, 50, 80];
  expect(plot([45, 50], 200, 70, 10, domain)).toMatchObject({
    low: 45,
    high: 50,
  });
  expect(plot([null, null], 200, 70, 10, domain)).toBeNull();
});
