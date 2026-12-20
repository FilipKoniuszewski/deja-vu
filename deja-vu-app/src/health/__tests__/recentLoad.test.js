import { expect, test } from "bun:test";
import { dailyLoad, loadBefore } from "../recentLoad";

const date = +new Date(2025, 2, 31);
function workout(days, points = 100, hour = 8) {
  const start = +new Date(2025, 2, 31 - days, hour);
  return { start, end: start + 3600000, points };
}
const prior = [8, 15, 22, 35].map((n) => workout(n));
test("counts two sessions, excludes the selected day and keeps calendar boundaries through DST", () => {
  const load = loadBefore(date, [
    ...prior,
    workout(1, 40),
    workout(1, 60, 14),
    workout(3, 10, 0),
    workout(7, 15, 0),
    workout(0, 200, 0),
    workout(-1),
    workout(36),
  ]);
  expect(load.week).toEqual({
    sessions: 4,
    measured: 4,
    points: 125,
    complete: true,
    estimated: false,
  });
  expect(load.threeDays.points).toBe(110);
  expect(load.fourWeeks.points).toBe(425);
  expect(load.usual).toBe(100);
  expect(load.change).toBe(25);
});
test("no observed workouts does not imply zero load", () => {
  expect(loadBefore(date, prior).week.points).toBeNull();
  expect(loadBefore(date, [workout(1), ...prior.slice(1)]).change).toBeNull();
});
test("missing HR or zones and sessions crossing the cutoff suppress comparisons", () => {
  for (const missing of [workout(1, null), { ...workout(1), end: date + 1 }]) {
    const result = loadBefore(date, [...prior, missing, workout(2, 56)]);
    expect(result.week).toEqual({
      sessions: 2,
      measured: 1,
      points: 56,
      complete: false,
      estimated: false,
    });
    expect(result.change).toBeNull();
  }
  expect(
    loadBefore(date, [...prior, workout(12, null), workout(1)]).change,
  ).toBeNull();
});

test("Daily plots the same seven local days and points as the total", () => {
  const run = (days, points) => ({
    ...workout(days, points),
    activity: "Running",
  });
  const result = dailyLoad(date, [
    run(8, 999),
    run(7, 42),
    run(1, 21),
    { ...run(1, 60), activity: "Cycling" },
    run(0, 999),
  ]);
  expect(result.load.week.points).toBe(123);
  expect(result.chart.map((day) => day.map((w) => w.points))).toEqual([
    [42],
    [],
    [],
    [],
    [],
    [],
    [21, 60],
  ]);
  const partial = dailyLoad(date, [run(1, 10), run(2, null)]);
  expect(partial.score).toBe("10");
  expect(partial.chart[5]).toEqual([{ activity: "Running", points: null }]);
  expect(partial.chart[6][0].points).toBe(10);
});

test("Daily keeps points distinct from missing readings and days without workouts", () => {
  const run = (days) => ({
    ...workout(days, null),
    activity: "Running",
    issue: "zones",
  });
  const result = dailyLoad(date, [run(7), run(1), run(1), run(8), run(0)]);
  expect(result.score).toBe("—");
  // Each unscored workout stays countable on its own day.
  expect(result.chart.map((day) => day.map((w) => w.points))).toEqual([
    [null],
    [],
    [],
    [],
    [],
    [],
    [null, null],
  ]);
  const scored = dailyLoad(date, [
    { ...run(1), points: 1000.4 },
    { ...run(1), points: 380.4 },
  ]);
  expect(scored.score).toBe("1,381");
});
