import { expect, test } from "bun:test";
import { trainingSummary } from "../trainingSummary";
import { outcomes } from "../outcomes";
const date = (i) => +new Date(2026, 2, 28 + i);
const records = [50, 62, 54, null, 57, 51, 48, 53].map((hrv, i) => ({
  date: date(i),
  hrv,
  resting: null,
}));
const report = (n, h = 1) => outcomes(records.slice(0, n), records, date(8), h);
const rating = {
  satisfaction: "Satisfied",
  difficulty: "Harder than expected",
};
function session(id, day, mean, feedback = null) {
  const start = date(day) + 8 * 3600000;
  return { id, start, end: start + 3600000, mean, rating: feedback };
}

test("two easy sessions contribute one HRV pair and use only rated sessions for percentages", () => {
  const a = session("a", 0, 1, rating),
    b = session("b", 0, 2.4);
  const groups = trainingSummary(report(1), [
    a,
    b,
    a,
    session("outside", 1, 4),
  ]);
  expect(groups).toHaveLength(1);
  expect(groups[0]).toMatchObject({
    name: "Easy",
    sessions: 2,
    rated: 1,
    satisfied: 1,
    harder: 1,
    paired: 1,
    days: 1,
    mean: 12,
  });
});
test("different intensities keep their ratings but assign HRV only to Mixed", () => {
  const groups = trainingSummary(report(1), [
    session("a", 0, 2, rating),
    session("b", 0, 3.5, {
      satisfaction: "Neutral",
      difficulty: "As expected",
    }),
  ]);
  expect(groups.map((g) => [g.name, g.rated, g.satisfied, g.paired])).toEqual([
    ["Easy", 1, 1, 0],
    ["Hard", 1, 0, 0],
    ["Mixed", 0, 0, 1],
  ]);
});
test("unknown sessions and absent records never label a rest day or bias a known group", () => {
  const groups = trainingSummary(report(3), [
    session("a", 0, 5),
    session("b", 0, undefined, rating),
    session("c", 1, 2.5),
  ]);
  expect(groups.find((g) => g.name === "Unclassified")).toMatchObject({
    days: 1,
    mean: 12,
    rated: 1,
  });
  expect(groups.find((g) => g.name === "Hard").mean).toBeNull();
  expect(groups.find((g) => g.name === "Moderate").mean).toBe(-8);
  expect(groups.find((g) => g.name === "No workouts found")).toMatchObject({
    days: 1,
    paired: 0,
    mean: null,
  });
});
test("horizon controls HRV, not feedback, and excludes the reference date", () => {
  const sessions = [session("a", 0, 4, rating), session("b", 1, 5)];
  const [week] = trainingSummary(report(2, 7), sessions);
  expect(week).toMatchObject({ days: 2, paired: 1, mean: 3, rated: 1 });
  expect(trainingSummary(report(2), sessions)[0].mean).toBe(2);
});
test("midnight crossings are excluded from single intensity day changes", () => {
  const a = { ...session("a", 0, 2), end: date(1) + 30000 };
  const groups = trainingSummary(report(1), [a]);
  expect(groups.find((g) => g.name === "Unclassified").days).toBe(1);
});

test("diagnostics group missing sessions by reason and omit classified sessions", async () => {
  const { missingByReason } = await import("../trainingSummary");
  const rows = [
    { issue: "coverage", activity: "Running" },
    { issue: "zones", activity: "Swimming" },
    { activity: "Cycling" },
    { issue: "zones", activity: "Walking" },
  ];
  expect(
    missingByReason(rows).map(([reason, items]) => [reason, items.length]),
  ).toEqual([
    ["zones", 2],
    ["coverage", 1],
  ]);
});

test("estimated intensity counts only distinct workouts in the affected group", () => {
  const swim = { ...session("swim", 0, 2), estimated: true };
  const groups = trainingSummary(report(2), [
    swim,
    swim,
    session("ride", 0, 2),
    session("run", 1, 4),
  ]);
  expect(groups.map((g) => [g.name, g.sessions, g.estimated])).toEqual([
    ["Easy", 2, 1],
    ["Hard", 1, 0],
  ]);
});
