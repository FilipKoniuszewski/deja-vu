import { expect, test } from "bun:test";
import { fictionalProfile } from "../../../scripts/fictionalProfiles";
import { reportContext } from "../reportContext";

test("new athlete gets a qualified HRV comparison without a rating pattern", () => {
  const { context } = reportContext(fictionalProfile("new"));
  expect(context).toMatchObject({
    version: 1,
    similarMornings: 3,
    recordedSessions: 3,
    training: null,
    coverage: { groupPairedCheckIns: 1, ratedSessions: 1 },
    nextMorning: {
      ratings: [],
      hrv: { coverage: { placement: "caveat", total: 3 }, higher: 3 },
    },
  });
  expect(context.nextMorning.hrv.relativeToPrior28Days).toBeUndefined();
});

test("months of history preserve conflicting signals and separate denominators", () => {
  const { context, localDates } = reportContext(
    fictionalProfile("established"),
  );
  expect(context.training).toMatchObject({
    coverage: { total: 7, possible: 8, placement: "caveat" },
    harderAndSatisfied: 4,
  });
  const { hrv, ratings } = context.nextMorning;
  expect(hrv.coverage.total).toBe(7);
  expect(hrv.relativeToPrior28Days.coverage.total).toBe(6);
  const rested = ratings.find((r) => r.metric === "rested");
  expect(rested).toMatchObject({
    worse: 4,
    same: 1,
    better: 1,
    withHrv: {
      coverage: { total: 6 },
      byChange: { higher: { worse: 3 } },
      relativeToPrior: { coverage: { total: 5 } },
    },
  });
  expect(rested.withHrv.sources.map((id) => localDates.get(id))).toEqual(
    fictionalProfile("established")
      .matches.slice(0, 6)
      .map((m) => m.date),
  );
  expect(ratings.find((r) => r.metric === "soreness").worse).toBe(3);
});

test("JSON excludes local dates, notes, session IDs and unexpected nested properties", () => {
  const input = fictionalProfile("established");
  for (const item of [
    input.reference,
    input.scores.get(input.reference.date),
    input.sessions[0],
    input.sessions[0].rating,
    input.week,
  ])
    item.note = "private";
  const { context, localDates } = reportContext(input);
  const json = JSON.stringify(context);
  expect(json).not.toMatch(/private|fictional-session|note|localDates/);
  for (const date of [...localDates.values(), input.reference.date])
    expect(json).not.toContain(String(date));
  expect(JSON.parse(json)).toEqual(context);
});

test("missing inputs stay unknown and an empty history cannot imply rest", () => {
  const input = fictionalProfile("new");
  const { context } = reportContext({
    ...input,
    reference: { ...input.reference, partial: true },
    scores: new Map(),
    matches: [],
    sessions: undefined,
    week: null,
  });
  expect(context).toMatchObject({
    reference: {
      hrvMs: null,
      sleepMinutes: null,
      scoresOutOfFive: null,
      previousSevenDays: null,
    },
    similarMornings: 0,
    recordedSessions: null,
    training: null,
    nextMorning: { ratings: [], hrv: null },
  });
  for (const invalid of [input.reference, input.matches[0]])
    expect(() =>
      reportContext({ ...input, matches: [...input.matches, invalid] }),
    ).toThrow();
});

test("less than half of possible pairs cannot support a narrative claim", () => {
  const input = fictionalProfile("established");
  const { context } = reportContext({
    ...input,
    history: input.history.slice(0, 6),
    incompleteScores: true,
  });
  expect(context.nextMorning.hrv).toBeNull();
  expect(context.coverage.groupPairedHrv).toBe(3);
  for (const r of context.nextMorning.ratings) {
    expect(r.coverage.reasons).toContain("incompleteRead");
    expect(r.withHrv).toBeUndefined();
  }
});
