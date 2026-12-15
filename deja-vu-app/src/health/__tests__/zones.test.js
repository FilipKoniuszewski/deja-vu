import { zoneDuration } from "../formatWorkout";
import { expect, test } from "bun:test";
import { heartSeries, timeInZones, isBoundaries } from "../zones";
const sample = (s, quantity) => ({ startDate: new Date(s * 1000), quantity });
const limits = [110, 130, 150, 170];

test("four strictly increasing whole bpm values are required", () => {
  expect(isBoundaries(limits)).toBe(true);
  for (const invalid of [
    null,
    [],
    [1, 2, 3, 4],
    [100, 110, 110, 130],
    [110, 130, 129, 150],
    [100, 110, 120, 130.1],
    ["100", 110, 120, 130],
    [100, 110, 120, 1000],
  ])
    expect(isBoundaries(invalid)).toBe(false);
});
test("use actual intervals, inclusive lower bounds, no extrapolated tail or long gaps", () => {
  const samples = [
    [0, 109],
    [2, 110],
    [8, 130],
    [38, 150],
    [42, 170],
    [52, 180],
    [83, 100],
  ].map(([s, v]) => sample(s, v));
  const { intervals } = heartSeries(samples.reverse(), 0, 90000, []);
  expect(timeInZones(intervals, limits)).toEqual([
    2000, 6000, 30000, 4000, 10000,
  ]);
});
test("ignore duplicates, invalid readings and out-of-session samples", () => {
  expect(
    heartSeries(
      [
        sample(-1, 180),
        sample(0, 120),
        sample(0, 120),
        sample(1, NaN),
        sample(2, 0),
        sample(6, 140),
      ],
      0,
      5000,
      [],
    ),
  ).toEqual({ average: 120, maximum: 120, intervals: [] });
  expect(heartSeries([], 0, 5000, [])).toEqual({
    average: null,
    maximum: null,
    intervals: [],
  });
});
test("even short pauses between two readings break the interval", () => {
  const series = heartSeries([sample(0, 125), sample(10, 130)], 0, 10000, [
    { time: 2000, paused: true },
    { time: 3000, paused: false },
  ]);
  expect(series.intervals).toEqual([]);
});

test("compact zone times round before splitting minutes and hours", () => {
  expect(zoneDuration(0)).toBe("0:00");
  expect(zoneDuration(59500)).toBe("1:00");
  expect(zoneDuration(2232000)).toBe("37:12");
  expect(zoneDuration(3599999)).toBe("1:00:00");
  expect(zoneDuration(3902000)).toBe("1:05:02");
});

test("swimming uses strict readings first and keeps pauses and long gaps out", async () => {
  const { selectIntervals } = await import("../zones");
  const { estimateIntensity } = await import("../intensity");
  function swim(times, duration, events = []) {
    const source = heartSeries(
      times.map((t) => sample(t, 120)),
      0,
      500000,
      events,
      90,
    );
    const { intervals, policy } = selectIntervals(
      source.intervals,
      duration,
      true,
    );
    return estimateIntensity(timeInZones(intervals, limits), duration, policy);
  }
  const clean = swim([0, 30, 60, 90, 120, 150, 180, 210, 240, 300], 300);
  expect(clean.confidence).toBe("High");
  expect(clean.load.points).toBe(8);
  expect(swim([0, 30, 60], 120).confidence).toBe("Estimated");
  expect(swim([0, 90], 181)).toBeNull();
  expect(swim([0, 91], 120)).toBeNull();
  expect(
    swim([0, 90], 120, [
      { time: 10000, paused: true },
      { time: 70000, paused: false },
    ]),
  ).toBeNull();
  expect(swim([], 120)).toBeNull();
  expect(swim([0, 60, 120], 120).confidence).toBe("Estimated");
});

test("continuous HR intervals keep their duration even if longer than a point gap", async () => {
  const { selectIntervals } = await import("../zones");
  const series = heartSeries(
    [{ ...sample(0, 120), measuredUntil: 120000 }],
    0,
    120000,
    [],
    90,
  );
  const selected = selectIntervals(series.intervals, 120, true);
  expect(selected.policy.confidence).toBe("High");
  expect(timeInZones(selected.intervals, limits)).toEqual([0, 120000, 0, 0, 0]);
});
test("coalesced readings are clipped to workout bounds and never count pauses or overlaps twice", () => {
  const series = heartSeries(
    [
      { ...sample(-10, 120), measuredUntil: 90000 },
      { ...sample(60, 150), measuredUntil: 140000 },
    ],
    0,
    120000,
    [
      { time: 10000, paused: true },
      { time: 30000, paused: false },
    ],
  );
  expect(timeInZones(series.intervals, limits)).toEqual([
    0, 40000, 0, 60000, 0,
  ]);
});
test("a measured span never fills the gap to a distant next measurement", () => {
  const series = heartSeries(
    [{ ...sample(0, 120), measuredUntil: 40000 }, sample(90, 145)],
    0,
    150000,
    [],
  );
  expect(timeInZones(series.intervals, limits)).toEqual([0, 40000, 0, 0, 0]);
});
