import { test, expect } from "bun:test";
import { heartThirds, powerSpread } from "../profile";
test("the same average can hide different power distributions", () => {
  const samples = (f) =>
    Array.from({ length: 60 }, (_, i) => ({
      startDate: new Date(i * 1000),
      quantity: f(i),
    }));
  expect(
    powerSpread(
      samples(() => 200),
      0,
      60000,
    ),
  ).toEqual([200, 200]);
  expect(
    powerSpread(
      samples((i) => (i % 2 ? 100 : 300)),
      0,
      60000,
    ),
  ).toEqual([100, 300]);
  expect(
    powerSpread(
      samples((i) => (i % 2 ? 0 : 400)),
      0,
      60000,
    ),
  ).toEqual([0, 400]);
  expect(
    powerSpread(
      samples(() => 200),
      0,
      120000,
    ),
  ).toBeUndefined();
  expect(
    powerSpread(samples(() => 200).slice(0, 20), 0, 20000),
  ).toBeUndefined();
});
test("thirds use recorded time, split intervals, and omit sparse readings", () => {
  const intervals = Array.from({ length: 9 }, (_, i) => ({
    rate: i < 4 ? 120 : 150,
    milliseconds: 20000,
  }));
  expect(heartThirds(intervals)).toEqual([120, 140, 150]);
  intervals[0].milliseconds += 60000;
  expect(heartThirds(intervals)).toEqual([120, 128, 150]);
  expect(heartThirds(intervals.slice(1))).toBeUndefined();
});
