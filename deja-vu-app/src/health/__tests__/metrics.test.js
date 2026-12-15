import { expect, test } from "bun:test";
import { heartMetrics, sleepingHeart } from "../metrics";
const at = (hour, minute = 0) => new Date(2026, 0, 1, hour, minute);
const sample = (hour, quantity, id = "com.apple.watch", minute = 0) => ({
  startDate: at(hour, minute),
  quantity,
  sourceRevision: { source: { name: id, bundleIdentifier: id } },
});
const interval = (from, to) => ({ start: +at(from), end: +at(to) });
const night = { date: +at(0), intervals: [interval(-2, 2), interval(3, 8)] };
const read = (hrv = [], rest = [], now = at(23, 59)) =>
  heartMetrics(night, now, hrv, rest);

test("sleep HRV includes the evening and late morning, skips wake gaps and rounds once", () => {
  const result = read([
    sample(8, 10),
    sample(2, 100),
    sample(7, 42.7),
    sample(-2, 40.4),
    sample(-3, 30),
  ]);
  expect(result).toMatchObject({ hrv: 42, count: 2, partial: false });
  expect(result.hrvReadings).toEqual([
    { time: +at(-2), ms: 40.4 },
    { time: +at(7), ms: 42.7 },
  ]);
});
test("early refresh excludes later readings and marks ongoing sleep", () => {
  expect(
    read([sample(1, 40), sample(4, 70)], [sample(8, 50)], at(3)),
  ).toMatchObject({ hrv: 40, count: 1, partial: true, resting: null });
});
test("no fixed window fallback without sleep and resting HR remains independent", () => {
  expect(
    heartMetrics(
      { date: +at(0), intervals: [] },
      at(9),
      [sample(1, 80)],
      [sample(8, 50)],
    ),
  ).toMatchObject({ hrv: null, resting: 50, count: 0 });
  expect(sleepingHeart([], [sample(1, 45)], at(9)).sleeping).toBeNull();
});
test("sleeping HR uses only the preferred source during sleep", () => {
  expect(
    sleepingHeart(
      night.intervals,
      [sample(-1, 46), sample(2, 110), sample(7, 50), sample(1, 90, "other")],
      at(9),
    ),
  ).toMatchObject({
    sleeping: 48,
    sleepingCount: 2,
    sleepingSource: "com.apple.watch",
  });
});
test("resting HR is the latest reading on the local calendar day", () => {
  expect(
    read([], [sample(24, 56), sample(21, 51), sample(-1, 63), sample(0, 48)]),
  ).toMatchObject({ hrv: null, resting: 51 });
});
test("avoid mixing sources and preserve independent source labels", () => {
  expect(
    read(
      [sample(0, 10, "mirror"), sample(1, 20, "mirror"), sample(1, 54)],
      [sample(1, 60, "other")],
    ),
  ).toMatchObject({
    hrv: 54,
    count: 1,
    hrvSource: "com.apple.watch",
    restingSource: "other",
  });
});
test("missing or invalid data never becomes zero", () => {
  expect(read([sample(0, NaN), sample(1, -2)], [sample(0, 0)])).toMatchObject({
    hrv: null,
    count: 0,
    resting: null,
  });
});
test("clock changes keep the same local boundaries", () => {
  for (const [month, day] of [
    [2, 29],
    [9, 25],
  ]) {
    const local = (h) => new Date(2026, month, day, h);
    const readings = [5, 6].map((h) => ({
      ...sample(0, 45),
      startDate: local(h),
    }));
    expect(
      heartMetrics(
        { date: +local(0), intervals: [{ start: +local(0), end: +local(6) }] },
        local(7),
        readings,
        [],
      ).count,
    ).toBe(1);
  }
});
