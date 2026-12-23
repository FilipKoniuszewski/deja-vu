import { expect, test } from "bun:test";
import { explorerDays, sportGroups, explorerMetrics } from "../explorerDays";
import { outcomes } from "../outcomes";

const date = (n) => +new Date(2026, 2, n);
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
      [date(29), { energy: 2 }],
      [date(30), { energy: 2 }],
      [date(31), { energy: 5 }],
    ]),
    notes: new Map([[date(29), "Heavy legs"]]),
  };
  const days = explorerDays(matches, report, [], entries);
  expect(matches.map((d) => d.date)).toEqual([date(28), date(30), date(29)]);
  expect(days.map((d) => d.date)).toEqual([date(30), date(29), date(28)]);
  expect(days[0].nextEnergy).toBeUndefined();
  expect(days[1]).toMatchObject({
    note: "Heavy legs",
    energy: 2,
    nextEnergy: 2,
    nextHrv: null,
    nextResting: 50,
  });
  expect(days[2]).toMatchObject({ nextEnergy: 2, nextResting: 51 });
  expect(days[2].energy).toBeUndefined();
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
    intensity: "Est. Hard",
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

test("offer only populated columns, including zero HRV change and a standalone next energy score", () => {
  const day = { hrv: 60, nextHrv: null, workouts: [] };
  expect(explorerMetrics([day])).toEqual([]);
  const energy = { ...day, nextEnergy: 2 };
  expect(explorerMetrics([energy])).toEqual(["Next energy"]);
  const pair = { ...day, nextHrv: 60 };
  const rated = { ...day, workouts: [{}, { satisfaction: "Neutral" }] };
  expect(explorerMetrics([rated])).toEqual(["Satisfaction"]);
  expect(explorerMetrics([rated, energy, pair])).toEqual([
    "Next HRV",
    "Next energy",
    "Satisfaction",
  ]);
});
