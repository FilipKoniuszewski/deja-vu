import { expect, test } from "bun:test";
import { nights } from "../nights";

const now = new Date(2026, 0, 1, 10);
const hour = (h) => +new Date(2026, 0, 1, h);
function sample(
  from,
  to,
  value = 1,
  bundle = "com.apple.health",
  name = "Watch",
) {
  return { start: hour(from), end: hour(to), name, bundle, value };
}
const first = (...samples) => nights(samples, now)[0];
test("returns seven local dates across New Year with explicit gaps", () => {
  const rows = nights([], now);
  expect(rows).toHaveLength(7);
  expect(rows[6].date).toBe(hour(-144));
  expect(rows.every((r) => r.minutes === null && r.source === null)).toBe(true);
});
test("merges overlaps and duplicates, excluding awake and in-bed intervals", () => {
  expect(
    first(
      sample(-2, 0, 3),
      sample(-1, 2, 4),
      sample(-1, 2, 4),
      sample(2, 3, 2),
      sample(3, 5, 5),
      sample(-4, 7, 0),
    ).minutes,
  ).toBe(360);
});
test("AutoSleep takes priority without combining sources", () => {
  expect(
    first(sample(-2, 6), sample(0, 5, 1, "test.sleep", "AutoSleep")),
  ).toMatchObject({ source: "AutoSleep", minutes: 300 });
});
test("uses a single Apple source when AutoSleep has only in-bed data", () => {
  expect(
    first(
      sample(-2, 6),
      sample(-1, 2, 1, "com.apple.other"),
      sample(-3, 7, 0, "test.autosleep", "AutoSleep"),
    ),
  ).toMatchObject({ source: "Watch", minutes: 480 });
});
test("separates evening naps and clips at query time", () => {
  expect(first(sample(-6, -5), sample(-2, 12)).minutes).toBe(720);
});
test("a block must reach the wake date before duration or source priority matters", () => {
  const evening = sample(-6, -2);
  expect(first(evening)).toMatchObject({ minutes: null, intervals: [] });
  expect(first(sample(-2, 0)).minutes).toBe(120);
  expect(first(evening, sample(0, 3))).toMatchObject({
    minutes: 180,
    intervals: [{ start: hour(0), end: hour(3) }],
  });
  expect(
    first(sample(-5, -4, 1, "test.sleep", "AutoSleep"), sample(-1, 7)),
  ).toMatchObject({
    source: "Watch",
    minutes: 480,
  });
});
test("ignores daytime naps and unsupported sources", () => {
  expect(
    first(sample(-10, -8), sample(1, 6, 1, "other", "Other")).minutes,
  ).toBeNull();
});
test("uses actual elapsed time across clock changes", () => {
  for (const [month, day] of [
    [2, 29],
    [9, 25],
  ]) {
    const at = (h) => new Date(2026, month, day, h);
    const expected =
      480 + at(8).getTimezoneOffset() - at(0).getTimezoneOffset();
    expect(
      nights([{ ...sample(0, 8), start: +at(0), end: +at(8) }], at(11))[0]
        .minutes,
    ).toBe(expected);
  }
});

test("explicit awake records split overlapping sleep only for the selected source", () => {
  expect(
    first(
      sample(-2, 8),
      sample(1, 2, 2),
      sample(4, 5, 2, "com.apple.other"),
      sample(-6, -5),
    ),
  ).toMatchObject({
    minutes: 540,
    intervals: [
      { start: hour(-2), end: hour(1) },
      { start: hour(2), end: hour(8) },
    ],
  });
  expect(first(sample(1, 4), sample(1, 4, 2)).minutes).toBeNull();
});
