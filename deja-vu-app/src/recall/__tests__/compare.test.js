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

test("soft scores allow either former limit to be exceeded within the prior year", () => {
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
  expect(result.matches.map((m) => m.date)).toEqual([date(-3), date(-2)]);
  expect(result.matches[0]).toMatchObject({ hrvDelta: 0, sleepDelta: 31 });
});
test("rank by smooth similarity, ignoring outcomes", () => {
  const result = compareMornings(reference, [
    day(-1, 55),
    day(-6, 50, 426),
    { ...day(-3, 49), outcome: "rest" },
    day(-10),
  ]);
  expect(result.matches.map((m) => m.date)).toEqual(
    [-10, -6, -3, -1].map((n) => date(n)),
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
    referenceChange: null,
  });
  expect(compareMornings(reference, [day(-2, 70)])).toEqual({
    available: 1,
    matches: [],
    referenceChange: null,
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

test("relative HRV beats a raw match when historical baselines differ", () => {
  const history = [day(-40, 63), day(-80, 51)];
  for (const [offset, hrv] of [
    [0, 60],
    [-40, 75],
    [-80, 50],
  ]) {
    for (let i = 1; i <= 28; i++) history.push(day(offset - i, hrv, null));
  }
  const result = compareMornings(reference, history);
  expect(result.matches[0]).toMatchObject({
    date: date(-40),
    personalized: true,
    hrvDelta: 13,
  });
  expect(result.matches[0].score).toBeGreaterThan(99);
});
test("the oldest match can use earlier baseline dates but never later readings", () => {
  const history = [
    day(-365),
    ...Array.from({ length: 28 }, (_, i) => day(-366 - i, 60)),
    ...Array.from({ length: 28 }, (_, i) => day(-1 - i, 60)),
  ];
  const result = compareMornings(reference, history);
  expect(result.available).toBe(29);
  expect(result.matches[0].date).toBe(date(-365));
  expect(result.matches[0].score).toBe(100);
});
test("missing ratings reduce the margin without outweighing clearly different feedback", () => {
  const scores = new Map([
    [date(0), { energy: 1, rested: 1, soreness: 1, motivation: 1 }],
    [date(-1), { energy: 3, rested: 3, soreness: 3, motivation: 3 }],
  ]);
  const { matches } = compareMornings(reference, [day(-1), day(-10)], {
    scores,
  });
  expect(matches[0].parts).toEqual({
    physiology: 1,
    sleep: 1,
    training: null,
    checkIn: null,
  });
  expect(matches[0].score).toBeCloseTo(75 + (25 * 55) / 75);
  expect(matches[1].parts.checkIn).toBe(0.5);
  expect(matches[1].score).toBeCloseTo((100 * 65) / 75);
});
test("same-day sessions and outcomes do not influence either morning", () => {
  const session = (d, points) => ({
    start: date(d, 9),
    end: date(d, 10),
    points,
    mean: 2,
    seconds: 3600,
  });
  const records = [session(-1, 120), session(-61, 120)];
  const match = () =>
    compareMornings(reference, [day(-60)], { records }).matches[0];
  expect(match().parts.training).toBe(1);
  records.push(session(-60, 800), session(0, 800));
  expect(match().score).toBe(100);
  records.push(session(-61, 600));
  expect(match().parts.training).toBeLessThan(1);
});
test("ties prefer recent dates and outcomes are limited to the top 20", () => {
  const result = compareMornings(
    reference,
    Array.from({ length: 40 }, (_, i) => day(-1 - i)),
  );
  expect(result.available).toBe(40);
  expect(result.matches).toHaveLength(20);
  expect(result.matches[0].date).toBe(date(-1));
  expect(result.matches.at(-1).date).toBe(date(-20));
});

test("session counts alone cannot inflate similarity or change ordering", () => {
  const history = [day(-40, 53), day(-90, 52)];
  const before = compareMornings(reference, history);
  const records = [-1, -41, -91, -92].map((d) => ({
    start: date(d, 7),
    end: date(d, 8),
    points: null,
  }));
  expect(compareMornings(reference, history, { records })).toEqual(before);
});
test("a single complete load window receives only its supported weight", () => {
  const records = [-1, -41, -5, -45].map((d) => ({
    start: date(d, 8),
    end: date(d, 9),
    points: d === -5 ? null : 90,
  }));
  const { matches } = compareMornings(reference, [day(-40, 53)], { records });
  expect(matches[0].load).toEqual({ days: 3, reference: 90, match: 90 });
  expect(matches[0].trainingWeight).toBe((25 * 3) / 8);
  expect(matches[0].trainingWeight).toBeLessThan(25);
});

test("estimated swims halve only the affected HR terms, once even when both sides use estimates", () => {
  const swim = (d, estimated) => ({
    start: date(d, 9),
    end: date(d, 10),
    seconds: 3600,
    mean: 2,
    points: 120,
    estimated,
  });
  const weight = (a, b) =>
    compareMornings(reference, [day(-60)], {
      records: [swim(-1, a), swim(-61, b)],
    }).matches[0].trainingWeight;
  expect(weight(false, false)).toBe((25 * 7) / 8);
  expect(weight(true, false)).toBe((25 * 4.5) / 8);
  expect(weight(false, true)).toBe(weight(true, true));
});

test("a comparable check-in beats a slightly closer morning with no check-in", () => {
  const rating = { energy: 3, rested: 3, soreness: 3, motivation: 3 };
  const scores = new Map([
    [date(0), rating],
    [date(-10), { ...rating, energy: 4 }],
  ]);
  const history = [day(-1), day(-10)];
  const { matches } = compareMornings(reference, history, { scores });
  expect(matches[0].date).toBe(date(-10));
  expect(matches[0].score).toBeCloseTo(98.66667);
  expect(matches[1].score).toBeCloseTo(93.33333);
  scores.delete(date(0));
  expect(compareMornings(reference, history, { scores })).toEqual(
    compareMornings(reference, history),
  );
});

test("shared load wins a close comparison and a missing window cannot remove an eligible day", () => {
  const history = [day(-10), day(-40, 51), day(-70, 56), day(-100, 57)];
  const records = [-1, -41].map((d) => ({
    start: date(d, 9),
    end: date(d, 10),
    points: 120,
    mean: 2,
    seconds: 3600,
  }));
  const { matches } = compareMornings(reference, history, { records });
  expect(matches.map((m) => m.date)).toEqual(
    [-40, -10, -70].map((n) => date(n)),
  );
  expect(matches[1].score).toBeCloseTo(75 + (25 * 55) / (55 + (25 * 7) / 8));
  expect(matches[2].score).toBeGreaterThanOrEqual(75);
});

test("coverage is applied before the top 20 selection", () => {
  const rating = { energy: 3, rested: 3, soreness: 3, motivation: 3 };
  const scores = new Map([
    [date(0), rating],
    [date(-105), rating],
  ]);
  const history = Array.from({ length: 21 }, (_, i) => day(-5 * (i + 1)));
  const { matches } = compareMornings(reference, history, { scores });
  expect(matches[0].date).toBe(date(-105));
  expect(matches).toHaveLength(20);
});

test("sleeping HR reorders otherwise identical mornings only with paired readings", () => {
  const history = [day(-1), day(-10)];
  const sleepingRates = new Map([
    [date(-1), 55],
    [date(-10), 50],
  ]);
  const original = compareMornings(reference, history);
  expect(compareMornings(reference, history, { sleepingRates })).toEqual(
    original,
  );
  sleepingRates.set(date(0), 50);
  const { matches } = compareMornings(reference, history, { sleepingRates });
  expect(matches[0]).toMatchObject({
    date: date(-10),
    score: 100,
    sleepingDelta: 0,
  });
  expect(matches[1].sleepingDelta).toBe(5);
  expect(matches[1].parts.physiology).toBeCloseTo((3 + 0.5) / 4);
  sleepingRates.delete(date(-1));
  expect(
    compareMornings(reference, history, { sleepingRates }).matches[1],
  ).toEqual(original.matches[0]);
});

test("exact ties prefer more scored signals before recency", () => {
  const history = [day(-1), day(-10), day(-20)];
  const sleepingRates = new Map([
    [date(0), 50],
    [date(-10), 50],
    [date(-20), 50],
  ]);
  const { matches } = compareMornings(reference, history, { sleepingRates });
  expect(matches.map((m) => [m.date, m.score])).toEqual([
    [date(-10), 100],
    [date(-20), 100],
    [date(-1), 100],
  ]);
});

test("a better unrounded score wins even with fewer signals", () => {
  const sleepingRates = new Map([
    [date(0), 50],
    [date(-1), 50],
  ]);
  const { matches } = compareMornings(reference, [day(-1, 50, 421), day(-10)], {
    sleepingRates,
  });
  expect(matches.map((m) => Math.round(m.score))).toEqual([100, 100]);
  expect(matches[0].date).toBe(date(-10));
});

test("unscored resting HR and later outcomes cannot break ties", () => {
  const rates = new Map([
    [date(0), 48],
    [date(-10), 71],
  ]);
  const history = [day(-1), { ...day(-10), outcome: "rest" }];
  const { matches } = compareMornings(reference, history, { rates });
  expect(matches.map((m) => m.date)).toEqual([date(-1), date(-10)]);
  expect(matches[1].restingDelta).toBe(23);
});
