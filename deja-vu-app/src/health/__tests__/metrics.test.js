import { expect, test } from "bun:test";
import { heartMetrics } from "../metrics";
const at = (hour, minute = 0) => new Date(2026, 0, 1, hour, minute);
const sample = (hour, quantity, id = "com.apple.watch", minute = 0) => ({
  startDate: at(hour, minute),
  quantity,
  sourceRevision: { source: { name: id, bundleIdentifier: id } },
});
const read = (hrv = [], rest = [], now = at(23, 59)) =>
  heartMetrics(+at(0), now, hrv, rest);

test("mean uses local midnight inclusive to 6 am exclusive, rounded once", () => {
  expect(
    read([
      sample(-1, 30),
      sample(0, 40.4),
      sample(5, 42.7, undefined, 59),
      sample(6, 70),
    ]),
  ).toMatchObject({ hrv: 42, count: 2, partial: false });
});
test("early refresh excludes later readings and marks partial HRV", () => {
  expect(
    read([sample(1, 40), sample(4, 70)], [sample(8, 50)], at(3)),
  ).toMatchObject({ hrv: 40, count: 1, partial: true, resting: null });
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
    expect(heartMetrics(+local(0), local(7), readings, []).count).toBe(1);
  }
});
