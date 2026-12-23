import { expect, test } from "bun:test";
import {
  shortActivity,
  unbroken,
  workoutDuration,
  workoutPace,
} from "../formatWorkout";

test("pace is per km for runs and walks and per 100 m for swims", () => {
  expect(
    workoutPace({ activity: "Running", seconds: 2400, meters: 8050 }),
  ).toEqual({ value: "4:58", per: "/km" });
  expect(
    workoutPace({ activity: "Walking", seconds: 3600, meters: 6000 }),
  ).toEqual({ value: "10:00", per: "/km" });
  expect(
    workoutPace({ activity: "Swimming", seconds: 2700, meters: 2000 }),
  ).toEqual({ value: "2:15", per: "/100 m" });
});

test("pace is missing for other sports and without a distance", () => {
  expect(
    workoutPace({ activity: "Cycling", seconds: 3600, meters: 30000 }),
  ).toBeNull();
  expect(
    workoutPace({ activity: "Running", seconds: 2400, meters: null }),
  ).toBeNull();
  expect(workoutPace({ activity: "Running", seconds: 2400, meters: 0 })).toBe(
    null,
  );
  expect(
    workoutPace({ activity: "Running", seconds: 0, meters: 5000 }),
  ).toBeNull();
});

test("compact rows shorten long HealthKit names and keep durations whole", () => {
  expect(shortActivity("Traditional strength training")).toBe("Strength");
  expect(shortActivity("Swimming")).toBe("Swimming");
  expect(unbroken(workoutDuration(83 * 60))).toBe("1\u00a0h\u00a023\u00a0min");
});
