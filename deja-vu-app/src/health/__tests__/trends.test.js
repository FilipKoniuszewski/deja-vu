import { expect, test } from "bun:test";
import { trendPoints, plot } from "../trends";

test("absent measurements break the line and keep their slot", () => {
  const chart = plot([60, 68, null, 52, 60], 250, 80, 10);
  expect(chart.segments.map((s) => s.index)).toEqual([0, 3]);
  expect(chart.points[2]).toBeNull();
  expect(chart.points[3]).toEqual({ x: 175, y: 80 });
  expect(chart.low).toBe(52);
  expect(chart.high).toBe(68);
});
test("constant, single and empty series are safe", () => {
  expect(plot([null, null], 200, 80, 10)).toBeNull();
  expect(plot([null, 52, null], 300, 80, 10).points[1]).toEqual({
    x: 150,
    y: 40,
  });
  expect(plot([52, 52], 200, 80, 10).segments[0].angle).toBe(0);
});
test("both charts share date positions but have independent vertical scales", () => {
  const hrv = plot([80, 81, 82], 300, 80, 20);
  const pulse = plot([54, null, 44], 300, 80, 10);
  expect(hrv.points[2].x).toBe(pulse.points[2].x);
  expect(hrv.points[2].y).toBe(36);
  expect(pulse.points[2].y).toBe(80);
});

test("year groups partial weeks and counts available days independently", () => {
  const days = Array.from({ length: 365 }, (_, i) => ({
    date: +new Date(2025, 0, 1 + i),
    hrv: [51, null, 50, 50][i] ?? null,
    resting: i === 4 ? 48 : null,
  }));
  const points = trendPoints(days, true);
  expect(points[0]).toMatchObject({
    length: 5,
    hrv: 50.3,
    hrvDays: 3,
    resting: 48,
    restingDays: 1,
  });
  expect(points[1]).toMatchObject({
    start: +new Date(2025, 0, 6),
    length: 7,
    hrv: null,
    resting: null,
  });
  expect(points.at(-1)).toMatchObject({ length: 3, date: days.at(-1).date });
  expect(points.reduce((sum, p) => sum + p.length, 0)).toBe(365);
  expect(trendPoints(days.slice(0, 30), false)).toHaveLength(30);
  expect(trendPoints([], true)).toEqual([]);
});
test("90D preserves daily peaks, gaps and the same baseline as 30D", () => {
  const days = Array.from({ length: 118 }, (_, i) => ({
    date: +new Date(2026, 8, 1 + i),
    hrv: i === 95 ? null : i === 96 ? 209 : 100,
    resting: 45,
    partial: false,
  }));
  const points = trendPoints(days, false, 28);
  expect(points).toHaveLength(90);
  expect(points.slice(-30)).toEqual(trendPoints(days.slice(-58), false, 28));
  expect(points[67].hrv).toBeNull();
  expect(points[68].hrv).toBe(209);
  expect(points[68].baseline.hrv).toBe(100);
});

test("VO2 max retains gaps and never shows a later estimate for a past date", () => {
  const days = Array.from({ length: 5 }, (_, i) => ({
    date: +new Date(2026, 0, 5 + i),
    hrv: null,
    resting: null,
  }));
  const estimates = new Map([
    [days[4].date, 63.4],
    [days[1].date, 61.2],
  ]);
  const daily = trendPoints(days, false, 0, estimates);
  expect(daily.map((d) => d.vo2)).toEqual([null, 61.2, null, null, 63.4]);
  expect(daily[0].lastFitness).toBeNull();
  expect(daily[3].lastFitness).toEqual({ date: days[1].date, value: 61.2 });
  expect(trendPoints(days, true, 0, estimates)[0]).toMatchObject({
    vo2: 62.3,
    vo2Days: 2,
  });
  expect(trendPoints(days, false, 2, estimates)[0]).toMatchObject({
    vo2: null,
    lastFitness: { date: days[1].date, value: 61.2 },
  });
});
test("VO2 max connects measured dates at their actual spacing without adding readings", () => {
  const values = [null, 60, null, null, 60, 62, null];
  const chart = plot(values, 280, 80, 4, values, { connectGaps: true });
  expect(chart.segments.map((s) => s.index)).toEqual([1, 4]);
  expect(chart.segments[0]).toMatchObject({ left: 60, width: 120, angle: 0 });
  expect(chart.points.map((p) => !!p)).toEqual(values.map((v) => v !== null));
  expect(
    plot([null, 61, null], 120, 80, 4, undefined, { connectGaps: true })
      .segments,
  ).toEqual([]);
});
test("weekly HRV excludes a partial night while the daily point remains available", () => {
  const days = [
    { date: +new Date(2026, 0, 5), hrv: 100, resting: 45, partial: false },
    { date: +new Date(2026, 0, 6), hrv: 160, resting: 49, partial: true },
  ];
  expect(trendPoints(days, true)[0]).toMatchObject({
    hrv: 100,
    hrvDays: 1,
    resting: 47,
    restingDays: 2,
  });
  expect(trendPoints(days, false)[1]).toMatchObject({
    hrv: 160,
    partial: true,
  });
});
