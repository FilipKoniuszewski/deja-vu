import { expect, test } from "bun:test";
import { plot } from "../trends";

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
