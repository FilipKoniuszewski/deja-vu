import { expect, test } from "bun:test";
import { overviewComparison, weeklyLoadText } from "../overview";
import { loadBefore } from "../recentLoad";

test("Daily compares sleep in minutes, HRV in percent and resting HR in bpm", () => {
  expect(overviewComparison(442, 438.2, "sleep")).toEqual({
    average: "7 h 18 min",
    difference: "+4 min",
  });
  expect(overviewComparison(162, 114.6, "ms")).toEqual({
    average: "114.6 ms",
    difference: "+41%",
  });
  expect(overviewComparison(42, 44.4, "bpm")).toEqual({
    average: "44.4 bpm",
    difference: "−2.4 bpm",
  });
});

test("zero remains visible while missing inputs suppress comparisons", () => {
  for (const [unit, zero] of [
    ["sleep", "0 min"],
    ["ms", "0%"],
    ["bpm", "0 bpm"],
  ]) {
    expect(overviewComparison(50, 50, unit).difference).toBe(zero);
    expect(overviewComparison(null, 50, unit)).toBeNull();
    expect(overviewComparison(50, null, unit)).toBeNull();
  }
});

const date = +new Date(2026, 3, 10);
function session(days, points, estimated = false) {
  const start = +new Date(2026, 3, 10 - days, 8);
  return { start, end: start + 3600000, points, estimated };
}
const prior = [8, 15, 22, 29].map((d) => session(d, 100));
const display = (records) => weeklyLoadText(loadBefore(date, records));

test("weekly context distinguishes partial, absent and unscored sessions", () => {
  expect(display([...prior, session(1, 80, true), session(1, null)])).toEqual({
    score: "80 pts",
    detail: "Based on 1 of 2 workouts · Estimated load",
  });
  expect(display(prior)).toEqual({
    score: null,
    detail: "No workouts recorded",
  });
  expect(display([session(1, null)]).detail).toBe("Check zones and HR data");
  expect(display([session(1, 80)])).toEqual({ score: "80 pts", detail: "" });
  expect(weeklyLoadText(null).detail).toBe("Unavailable");
});

test("weekly comparisons flag estimates in the appropriate period", () => {
  expect(display([...prior, session(1, 100)]).detail).toBe("0% vs 4-week avg");
  expect(display([...prior, session(1, 118, true)]).detail).toBe(
    "18% above 4-week avg · Estimated load",
  );
  expect(
    display([...prior.slice(1), session(8, 100, true), session(1, 80)]).detail,
  ).toBe("20% below 4-week avg · Estimated average");
});
