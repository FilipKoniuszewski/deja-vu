import { expect, test } from "bun:test";
import { localSummary } from "../localSummary";

test("local history keeps the visible observations and distinct HRV counts without the note", () => {
  const text = localSummary({
    headline: "5 similar mornings",
    workoutSummary: "4 workouts across 3 days",
    training: "Two rides.",
    recovery: "Energy stayed the same.",
    hrvPairCount: 5,
    averageHrv: "0 ms",
    baseline: { count: 3, before: -2, after: 0 },
    note: "Private note",
  });
  expect(text).toBe(
    "5 similar mornings\n4 workouts across 3 days\n\nTraining\nTwo rides.\n\n" +
      "The next morning\nEnergy stayed the same.\n\nHRV · 5 pairs\n" +
      "Average change by the next morning 0 ms\nVs. your prior 28-day average · 3 dates\n" +
      "Similar morning −2% → Next morning 0%",
  );
  expect(localSummary({ headline: "No comparable mornings yet." })).toBe(
    "No comparable mornings yet.",
  );
});
