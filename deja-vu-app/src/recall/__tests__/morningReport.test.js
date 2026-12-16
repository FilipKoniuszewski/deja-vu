import { expect, test } from "bun:test";
import { morningReport } from "../morningReport";
import { outcomes } from "../outcomes";

function report(changes, workouts = null, includeNextDayHrv = true) {
  const dates = changes.map((_, i) => new Date(2026, 0, i * 2 + 1).getTime());
  const history = dates.flatMap((date, i) => [
    { date, hrv: 50, resting: null },
    {
      date: +new Date(2026, 0, i * 2 + 2),
      hrv: changes[i] === null ? null : 50 + changes[i],
      resting: null,
    },
  ]);
  return morningReport(
    outcomes(
      dates.map((date) => ({ date })),
      history,
      +new Date(2026, 1, 1),
      1,
    ),
    workouts && new Map(workouts.map((sessions, i) => [dates[i], sessions])),
    includeNextDayHrv,
  );
}

test("counts sessions on matched dates separately from days and uses all available pairs", () => {
  expect(report([1, 1, -20, null], [["Run", "Swim"], ["Ride"]])).toBe(
    "You logged 3 workouts on 2 of 4 matched days. Your HRV was higher the next morning in 2 of 3 comparisons.",
  );
});
test("does not interpret missing data as rest or unchanged HRV", () => {
  expect(report([1, 1, null])).toBe("");
  expect(report([1, null], [["Swim"]])).toBe(
    "You logged 1 workout on 1 of 2 matched days.",
  );
  expect(report([null], [])).toContain("No workouts were found");
  expect(report([])).toBe("");
});
test("describes ties without choosing a direction", () => {
  expect(report([1, 0, -1])).toBe(
    "Next-morning HRV was higher once, lower once and unchanged once.",
  );
  expect(report([1, 1, -1, -1])).toBe(
    "Next-morning HRV was higher twice and lower twice.",
  );
});
test("keeps unchanged and lower readings distinct", () => {
  expect(report([0, 0, -1])).toContain("unchanged the next morning in 2 of 3");
  expect(report([-1, -1, 0])).toContain("lower the next morning in 2 of 3");
});

test("expanded reports keep workout counts without repeating next-day HRV", () => {
  expect(report([1, 2, 3], [["Ride"]], false)).toBe(
    "You logged 1 workout on 1 of 3 matched days.",
  );
});
