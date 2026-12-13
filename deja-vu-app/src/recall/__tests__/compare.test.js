import { expect, test } from "bun:test";
import { compareMornings } from "../compare";
import { nights } from "../../sleep/nights";
const date = (offset, hour = 0) => +new Date(2026, 3, 1 + offset, hour);
const day = (offset, hrv = 50, minutes = 420) => ({
  date: date(offset),
  hrv,
  minutes,
  partial: false,
  count: 2,
});
const reference = day(0);

test("only prior 365 calendar dates, both thresholds inclusive", () => {
  const history = [
    day(-366),
    day(-365, 55, 390),
    day(-1, 45, 450),
    day(-2, 56),
    day(-3, 50, 451),
    day(0),
    day(1),
  ];
  const result = compareMornings(reference, history);
  expect(result.available).toBe(4);
  expect(result.matches.map((m) => m.date)).toEqual([date(-1), date(-365)]);
  expect(result.matches[0]).toMatchObject({ hrvDelta: -5, sleepDelta: 30 });
});
test("rank by normalized absolute differences then recency, ignoring outcomes", () => {
  const result = compareMornings(reference, [
    day(-1, 55),
    day(-6, 50, 426),
    { ...day(-3, 49), outcome: "rest" },
    day(-10),
  ]);
  expect(result.matches.map((m) => m.date)).toEqual(
    [-10, -3, -6, -1].map((n) => date(n)),
  );
});
test("missing and partial readings do not enter the denominator", () => {
  const incomplete = [
    day(-1, null),
    day(-2, 50, null),
    { ...day(-3), count: 0 },
    { ...day(-4), partial: true },
  ];
  expect(compareMornings(reference, incomplete)).toEqual({
    available: 0,
    matches: [],
  });
  expect(compareMornings(reference, [day(-2, 70)])).toEqual({
    available: 1,
    matches: [],
  });
  for (const d of incomplete) expect(compareMornings(d, [])).toBeNull();
});
test("compare prior nights only up to the same local time, including DST", () => {
  const samples = [-1, -3].map((d) => ({
    start: date(d, 0),
    end: date(d, 10),
    value: 1,
    bundle: "com.apple.test",
    name: "Watch",
  }));
  const rows = nights(
    samples,
    new Date(date(0) - 1),
    365,
    new Date(date(0, 7)),
  );
  expect(rows).toHaveLength(365);
  expect(rows[0].minutes).toBe(420);
  expect(rows[2].minutes).toBe((date(-3, 7) - date(-3)) / 60000);
  expect(rows.at(-1).date).toBe(date(-365));
});
