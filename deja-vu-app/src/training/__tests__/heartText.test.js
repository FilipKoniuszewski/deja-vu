import { expect, test } from "bun:test";
import { heartText, withHeart } from "../heartText";

const at = (y, m, d) => +new Date(y, m - 1, d, 7);
const run = (start, averageHR, changes = {}) => ({
  id: String(start),
  sport: 37,
  activity: "Running",
  cycling: false,
  start,
  seconds: 2400,
  meters: 8000,
  watts: null,
  averageHR,
  ...changes,
});
const today = run(at(2026, 6, 11), 148);
const history = (values) =>
  withHeart(values.map((hr, i) => run(at(2026, 2 + i, 10), hr)));

test("keeps only earlier workouts with heart rate, oldest first", () => {
  const earlier = withHeart([
    run(at(2026, 5, 1), 150),
    run(at(2026, 3, 1), null),
    run(at(2026, 4, 1), 0),
    run(at(2026, 2, 1), 156),
  ]);
  expect(earlier.map((w) => w.averageHR)).toEqual([156, 150]);
});

test("places this workout among earlier ones without explaining why", () => {
  expect(heartText(today, history([158, 152, 153]), 3)).toBe(
    "Lowest average HR of these 4 runs at similar average pace, down from *158 bpm* in February.",
  );
  expect(heartText({ ...today, averageHR: 160 }, history([150, 147]), 2)).toBe(
    "Highest average HR of these 3 runs at similar average pace. Earlier runs ranged *147–150 bpm*.",
  );
  expect(heartText(today, history([150, 146]), 2)).toBe(
    "Within the range of earlier runs at similar average pace, *146–150 bpm*.",
  );
  // A tie with the lowest earlier value is not a new low.
  expect(heartText(today, history([148, 150]), 2)).toBe(
    "Within the range of earlier runs at similar average pace, *148–150 bpm*.",
  );
  expect(heartText(today, history([148, 148]), 2)).toBe(
    "Same average HR as all 2 earlier runs, *148 bpm*.",
  );
});

test("names the year for older matches and counts missing heart rate", () => {
  const old = [run(at(2025, 11, 20), 153)];
  expect(heartText(today, old, 1)).toBe(
    "*153 bpm* on 20 Nov 2025, *148 bpm* this time, at similar average pace.",
  );
  expect(
    heartText(today, [run(at(2025, 11, 20), 158), ...history([152])], 4),
  ).toBe(
    "Lowest average HR of these 3 runs at similar average pace, down from *158 bpm* in November 2025. Heart rate recorded for 2 of 4.",
  );
  const ride = run(at(2026, 6, 11), 140, {
    sport: 13,
    activity: "Cycling",
    cycling: true,
    watts: 210,
  });
  expect(heartText(ride, history([142, 141]), 2)).toBe(
    "Lowest average HR of these 3 rides at similar average power, down from *142 bpm* in February.",
  );
});
