import { expect, test } from "bun:test";
import { explorerDays, explorerMetrics, sportGroups } from "../explorerDays";
import { outcomes } from "../outcomes";

const date = (n) => +new Date(2026, 2, n);
const scores = { energy: 2, soreness: 3, motivation: 4, rested: 1 };
const matches = [28, 30, 29].map((n) => ({
  date: date(n),
  minutes: 420,
  hrv: 60,
}));
const history = matches.map((m, i) => ({
  ...m,
  resting: 49 + i,
  hrv: i === 2 ? null : 60,
}));
const report = outcomes(matches, history, date(31), 1);
function session(id, day, hour) {
  const start = +new Date(2026, 2, day, hour);
  return {
    id,
    start,
    end: start + 3600000,
    seconds: 3500,
    activity: "Cycling",
    rating: null,
  };
}
test("recent first keeps each day's own pairs and excludes the reference morning", () => {
  const entries = {
    scores: new Map([
      [date(29), scores],
      [date(30), scores],
      [date(31), { ...scores, energy: 5 }],
    ]),
    notes: new Map([[date(29), "Heavy legs"]]),
  };
  const days = explorerDays(matches, report, [], entries);
  expect(matches.map((d) => d.date)).toEqual([date(28), date(30), date(29)]);
  expect(days.map((d) => d.date)).toEqual([date(30), date(29), date(28)]);
  expect(days[0].nextScores).toBeUndefined();
  expect(days[1]).toMatchObject({
    note: "Heavy legs",
    scores,
    nextScores: scores,
    nextHrv: null,
    nextResting: 50,
  });
  expect(days[2]).toMatchObject({ nextScores: scores, nextResting: 51 });
  expect(days[2].scores).toBeUndefined();
});
test("local day across DST keeps separate workouts, durations, ratings and missing intensity", () => {
  const late = {
    ...session("late", 29, 23),
    mean: 4,
    estimated: true,
    rating: { difficulty: "As expected", satisfaction: "Satisfied" },
  };
  const early = session("early", 29, 6);
  const days = explorerDays(matches, report, [
    late,
    early,
    late,
    session("other", 30, 0),
  ]);
  expect(days.map((d) => d.workouts.length)).toEqual([1, 2, 0]);
  expect(days[1].workouts[0].intensity).toBeUndefined();
  expect(days[1].workouts[1]).toMatchObject({
    seconds: 3500,
    intensity: "Est. high average HR zone",
    rating: "As expected",
    satisfaction: "Satisfied",
  });
  expect(sportGroups(days)).toEqual([{ name: "Cycling", count: 3 }]);
});
test("a long sport legend preserves the workout count", () => {
  const days = [
    {
      workouts: [
        "Run",
        "Ride",
        "Walk",
        "Ride",
        "Swim",
        "Hike",
        "Walk",
        "Run",
        "Ride",
      ].map((sport) => ({ sport })),
    },
  ];
  expect(sportGroups(days).map((g) => g.count)).toEqual([3, 2, 2, 2]);
  expect(sportGroups([])).toEqual([]);
});

test("only columns with data appear, including zero HRV change and either kind of feedback", () => {
  const day = { hrv: 60, nextHrv: null, scores, workouts: [] };
  expect(explorerMetrics([day], true)).toEqual([]);
  expect(explorerMetrics([{ ...day, nextScores: scores }], true)).toEqual([
    "Next energy",
  ]);
  for (const workout of [
    { rating: "As expected" },
    { satisfaction: "Neutral" },
  ]) {
    const rated = { ...day, workouts: [workout] };
    expect(explorerMetrics([rated], true)).toEqual(["Feedback"]);
    expect(explorerMetrics([rated], false)).toEqual([]);
    expect(
      explorerMetrics(
        [rated, { ...day, nextHrv: 60, nextScores: scores }],
        true,
      ),
    ).toEqual(["Next HRV", "Next energy", "Feedback"]);
  }
});
