import { expect, test } from "bun:test";
import { scenarioRequest } from "../../../scripts/reportScenarios";

const sample = (name) => JSON.parse(scenarioRequest(name).input);

test("double days keep session, day and next-morning counts separate", () => {
  const { context: c } = sample("doubles");
  expect(c).toMatchObject({
    similarMornings: 8,
    recordedSessions: 14,
    training: { ratedDays: 7, coverage: { total: 13, possible: 14 } },
    nextMorning: { group: "2+ workouts", inRangeDays: 6 },
  });
  expect(
    c.nextMorning.ratings.find((r) => r.metric === "rested").withHrv.coverage
      .total,
  ).toBe(6);
});

test("personal reference comparisons stay separate from the historical group", () => {
  const high = sample("highHrv");
  expect(high.hrvVsPrevious28DayAveragePercent).toBe(37);
  expect(high.context.reference.scoresOutOfFive.rested).toBe(1);
  const short = sample("shortSleep");
  expect(short.consecutiveDaysWithHardWorkoutsImmediatelyBeforeToday).toBe(3);
  expect(short.context.reference.sleepMinutes).toBe(275);
  expect(short.context.reference.previousSevenDays.sessions).toBe(4);
  expect(short.context.recordedSessions).toBe(8);
});

test("two shared pairs cannot support a joint claim even with four HRV and six rating pairs", () => {
  const { context: c } = sample("motivation");
  expect(c.reference.scoresOutOfFive).toMatchObject({
    energy: 1,
    motivation: 5,
  });
  const { ratings, hrv } = c.nextMorning;
  expect(hrv.sources).toHaveLength(4);
  expect(ratings).toHaveLength(4);
  for (const r of ratings) {
    expect(r.sources).toHaveLength(6);
    expect(r.sources.filter((id) => hrv.sources.includes(id))).toHaveLength(2);
    expect(r.withHrv).toBeUndefined();
  }
});

test("sparse outcomes stay unavailable and a partial week cannot establish rest", () => {
  const { context: c } = sample("missing");
  expect(c).toMatchObject({
    reference: {
      scoresOutOfFive: null,
      previousSevenDays: { points: null, complete: false },
    },
    coverage: { groupPairedHrv: 3 },
    training: null,
    nextMorning: { ratings: [], hrv: null },
  });
});

test("mixed difficulty and satisfaction do not imply overlap", () => {
  const { context: c } = sample("mixed");
  expect(c.training).toMatchObject({
    difficulty: { "Easier than expected": 4, "Harder than expected": 4 },
    satisfaction: { Satisfied: 4 },
    harderAndSatisfied: 0,
  });
  expect(c.nextMorning.ratings.find((r) => r.metric === "rested").same).toBe(6);
});
