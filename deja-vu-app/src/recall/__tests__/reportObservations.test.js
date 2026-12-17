import { expect, test } from "bun:test";
import { dailyPreview } from "../dailyReport";
import { outcomes } from "../outcomes";
import { reportObservations } from "../reportObservations";

const date = (i) => +new Date(2026, 2, 28 + i);
const rating = {
  satisfaction: "Satisfied",
  difficulty: "Harder than expected",
};
function workout(i, id = String(i)) {
  return {
    id,
    start: date(2 * i),
    end: date(2 * i) + 3600000,
    mean: 4,
    rating,
  };
}
function sample(n, horizon = 1, reference = 30) {
  const matches = Array.from({ length: n }, (_, i) => ({ date: date(2 * i) }));
  const history = Array.from({ length: 2 * n + 8 }, (_, i) => ({
    date: date(i),
    hrv: 60 + i,
    resting: 50,
  }));
  const scores = new Map(
    history.map(({ date }, i) => [
      date,
      { rested: i % 2 ? 2 : 3, motivation: 3, soreness: 2, energy: 3 },
    ]),
  );
  const sessions = matches.map((_, i) => workout(i));
  return {
    scores,
    sessions,
    report: outcomes(matches, history, date(reference), horizon),
  };
}

test("three distinct observations keep workout evidence separate from paired dates across DST", () => {
  const input = sample(3);
  input.sessions.push(workout(0), workout(0, "second"));
  const result = reportObservations(input);
  expect(result.map((r) => r.metric)).toEqual(["harder", "rested", "hrv"]);
  expect(result[0]).toMatchObject({ total: 4, count: 4, name: "Hard" });
  expect(result[0].sessions.map((s) => s.id)).toEqual([
    "0",
    "second",
    "1",
    "2",
  ]);
  expect(result[1]).toMatchObject({
    context: "All matched days",
    total: 3,
    worse: 3,
  });
  expect(result[2]).toMatchObject({ total: 3, mean: 1 });
  expect(result[2].pairs[0]).toMatchObject({
    date: date(0),
    followUp: date(1),
    before: 60,
    after: 61,
    change: 1,
  });
});

test("heart coverage breaks ties and missing scores or sessions never create ratings or rest", () => {
  const { report } = sample(4);
  report.rows[0].hrv = null;
  const result = reportObservations({ report });
  expect(result.map((r) => r.metric)).toEqual(["resting", "hrv"]);
  expect(result[0]).toMatchObject({
    mean: 0,
    total: 4,
    context: "All matched days",
  });
  expect(result[1].pairs).toHaveLength(3);
  expect(reportObservations({ report, sessions: [] })[0].context).toBe(
    "No workouts found",
  );
});

test("an eligible load wins equal coverage and preserves estimates and independent denominators", () => {
  const input = sample(4);
  input.loads = new Map(
    input.report.rows.map(({ date }, i) => [
      date,
      { name: "Typical load", estimated: i === 0 },
    ]),
  );
  input.scores.delete(date(1));
  input.report.rows[0].resting = null;
  const [, felt, heart] = reportObservations(input);
  expect(felt).toMatchObject({
    context: "Typical load",
    total: 3,
    estimatedLoad: false,
    inRangeDays: 4,
    unpairedDays: 1,
  });
  expect(heart).toMatchObject({
    context: "Typical load",
    total: 4,
    estimatedLoad: true,
  });
  expect(felt.pairs.map(({ date, followUp }) => ({ date, followUp }))).toEqual(
    heart.pairs.slice(1).map(({ date, followUp }) => ({ date, followUp })),
  );
});

test("stronger personal coverage wins over an extreme HRV change in a smaller group", () => {
  const input = sample(7);
  input.sessions = undefined;
  input.loads = new Map(
    input.report.rows.map(({ date }, i) => [
      date,
      { name: i < 3 ? "Low load" : "High load" },
    ]),
  );
  input.report.rows[0].hrv.change = 90;
  expect(reportObservations(input)[1]).toMatchObject({
    context: "High load",
    mean: 1,
    total: 4,
  });
  input.scores.delete(date(13));
  expect(reportObservations(input)[0].context).toBe("High load");
  input.report.rows[6].hrv = null;
  input.report.rows[6].resting = null;
  expect(reportObservations(input)[0].context).toBe("Low load");
});

test("sparse evidence never becomes a pattern and workout feedback survives the cutoff", () => {
  expect(reportObservations(sample(2))).toEqual([]);
  const input = sample(3, 3, 7);
  expect(reportObservations(input).map((r) => r.metric)).toEqual(["harder"]);
  expect(reportObservations(input)[0]).toEqual(
    reportObservations(sample(3))[0],
  );
  const later = reportObservations(sample(3, 7));
  expect(later[1]).toMatchObject({ horizon: 7, context: "1 workout" });
  expect(later[2].pairs[0].followUp).toBe(date(7));
});

test("no common check-in history is required for workout feedback or paired physiology", () => {
  const input = sample(3);
  input.scores.clear();
  input.sessions.forEach(
    (w) => (w.rating = { ...rating, difficulty: "As expected" }),
  );
  expect(reportObservations(input).map((r) => r.metric)).toEqual([
    "satisfied",
    "hrv",
    "resting",
  ]);
});

test("rested coverage excludes other groups and dates reaching the reference, even with scores", () => {
  const input = sample(6, 3, 13);
  input.sessions = undefined;
  input.loads = new Map(
    input.report.rows.map(({ date }, i) => [
      date,
      { name: i === 4 ? "Low load" : "High load", estimated: i === 1 },
    ]),
  );
  input.scores.delete(date(9));
  input.scores.get(date(3)).rested = 4;
  input.scores.get(date(5)).rested = 3;
  const [felt] = reportObservations(input);
  expect(felt).toMatchObject({
    context: "High load",
    horizon: 3,
    inRangeDays: 4,
    unpairedDays: 1,
    better: 1,
    same: 1,
    worse: 1,
    total: 3,
    estimatedLoad: true,
    text: "How rested you felt 3 days later varied across 3 comparisons.",
  });
  expect(felt.pairs).toEqual([
    {
      date: date(0),
      followUp: date(3),
      before: 3,
      after: 4,
      change: 1,
      estimatedLoad: false,
    },
    {
      date: date(2),
      followUp: date(5),
      before: 3,
      after: 3,
      change: 0,
      estimatedLoad: true,
    },
    {
      date: date(4),
      followUp: date(7),
      before: 3,
      after: 2,
      change: -1,
      estimatedLoad: false,
    },
  ]);
});

test("Daily and details share the same rested sentence without heart readings or session metadata", () => {
  const { scores, report } = sample(5, 1, 9);
  scores.delete(date(2));
  const matches = report.rows.map(({ date }) => ({ date }));
  const result = { matches };
  const entry = {
    search: { result, history: [] },
    summaries: null,
    personal: { result, scores, incomplete: true },
  };
  const [felt] = reportObservations({
    scores,
    report: outcomes(matches, [], date(9), 1),
  });
  expect(felt).toMatchObject({
    context: "All matched days",
    inRangeDays: 4,
    unpairedDays: 1,
    total: 3,
    worse: 3,
  });
  expect(dailyPreview(entry, date(9)).recovery).toBe(felt.text);
  scores.delete(date(4));
  expect(dailyPreview(entry, date(9)).recovery).toBeFalsy();
  expect(
    reportObservations({ scores, report: outcomes(matches, [], date(9), 1) }),
  ).toEqual([]);
});
