import { expect, test } from "bun:test";
import { movingMean, trendPoints, plot } from "../trends";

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
test("trailing mean requires seven consecutive readings and shares the daily scale", () => {
  const values = [1, 2, 3, 4, 5, 6, 7, null, 3, 3, 3, 3, 3, 3, 3];
  const mean = movingMean(values);
  expect(mean[5]).toBeNull();
  expect(mean[6]).toBe(4);
  expect(mean.slice(7, 14)).toEqual(Array(7).fill(null));
  expect(mean[14]).toBe(3);
  expect(plot(mean, 150, 60, 1, values).points[14]).toEqual(
    plot(values, 150, 60, 1).points[14],
  );
});
