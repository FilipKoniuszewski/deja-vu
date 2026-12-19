import { expect, test } from "bun:test";
import {
  dayTitle,
  feedbackText,
  morningText,
  nextMorningText,
  workoutText,
} from "../dayText";

const run = { activity: "Running", seconds: 2889, meters: 9630 };
const rated = (satisfaction, difficulty) => ({
  version: 2,
  status: "saved",
  satisfaction,
  difficulty,
  note: "*private*",
});

test("the title separates unread, missing and recorded workouts", () => {
  expect(dayTitle(null)).toBe("Workouts unavailable");
  expect(dayTitle([])).toBe("No recorded workouts");
  expect(dayTitle([run])).toBe("Running, 48 min");
  expect(dayTitle([run, run])).toBe("2 workouts");
});

test("workout sentences use only recorded values", () => {
  expect(workoutText(run)).toBe("You ran *9.63 km* in *48 min*.");
  expect(workoutText({ ...run, meters: null })).toBe("You ran for *48 min*.");
  expect(workoutText({ ...run, meters: 0 })).toBe("You ran for *48 min*.");
  expect(
    workoutText({ activity: "Swimming", seconds: 5400, meters: 800 }),
  ).toBe("You swam *800 m* in *1 h 30 min*.");
  expect(
    workoutText({
      activity: "Traditional strength training",
      seconds: 1800,
      meters: null,
    }),
  ).toBe("You recorded *30 min* of traditional strength training.");
  expect(
    workoutText({ activity: "Other workout", seconds: 20, meters: null }),
  ).toBe("You recorded a workout of *20 s*.");
});

test("feedback keeps both answers and never invents one", () => {
  expect(feedbackText(rated("Satisfied", "Harder than expected"))).toBe(
    "It felt harder than expected and you were satisfied with it.",
  );
  expect(feedbackText(rated("Neutral", "As expected"))).toBe(
    "It felt as expected and you were neutral about it.",
  );
  expect(feedbackText({ status: "saved", feeling: "The same", note: "" })).toBe(
    "It felt the same.",
  );
  expect(feedbackText({ status: "skipped" })).toBe("You skipped rating it.");
  expect(feedbackText(null)).toBe("");
  expect(feedbackText(undefined)).toBe("");
});

test("the morning names both ratings", () => {
  expect(
    morningText({ energy: 2, soreness: 3, motivation: 4, rested: 3 }),
  ).toBe("You rated your energy *2 of 5* and feeling rested *3 of 5*.");
});

test("the next morning compares only complete pairs", () => {
  const base = {
    hrv: 53,
    partial: false,
    hrvBefore: 58,
    rested: 2,
    restedBefore: 3,
    late: false,
  };
  const text = (change) => nextMorningText({ ...base, ...change });
  expect(text({})).toBe(
    "Your HRV was *53 ms*, 5 ms lower than the day before. Feeling rested went from *3* to *2 of 5*.",
  );
  expect(text({ hrv: 58, rested: 3 })).toBe(
    "Your HRV was *58 ms*, the same as the day before. Feeling rested stayed at *3 of 5*.",
  );
  expect(text({ hrvBefore: null, restedBefore: null })).toBe(
    "Your HRV was *53 ms*. You rated feeling rested *2 of 5*.",
  );
  expect(text({ partial: true })).toStartWith(
    "Your HRV was *53 ms* from an incomplete night.",
  );
  expect(text({ hrv: null })).toStartWith("No HRV reading. Feeling rested");
  expect(text({ rested: null })).toEndWith("No check-in.");
  expect(text({ rested: null, late: true })).toEndWith(
    "The check-in was saved after noon.",
  );
  expect(text({ hrv: null, rested: null })).toBe("No HRV reading or check-in.");
});
