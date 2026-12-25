import { expect, test } from "bun:test";
import {
  trainingSummary,
  trainingHrvComparison,
  workoutCountSummary,
  savedRating,
  workoutObservation,
} from "../trainingSummary";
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

test("only saved v2 responses supply report ratings", () => {
  expect(savedRating(null)).toBeNull();
  expect(savedRating({ status: "skipped" })).toBeNull();
  expect(savedRating({ status: "saved", feeling: "Better" })).toBeNull();
  expect(
    savedRating({ status: "saved", version: 2, ...rating, note: "private" }),
  ).toEqual(rating);
});

const usual = { satisfaction: "Satisfied", difficulty: "As expected" };
const easy = (id, d) => session(id, d, 2, usual);
const observe = (sessions, h = 1) =>
  workoutObservation(trainingSummary(report(4, h), sessions));

test("sparse feedback, unknown intensity and one busy day produce no headline", () => {
  const two = [easy("a", 0), easy("b", 1)];
  expect(
    observe([
      ...two,
      two[0],
      session("c", 2, 2),
      session("d", 2, undefined, rating),
    ]),
  ).toBeNull();
  expect(observe([easy("a", 0), easy("b", 0), easy("c", 0)])).toBeNull();
});
test("counts sessions on mixed days once and keeps the observation across horizons", () => {
  const sessions = [
    easy("a", 0),
    easy("b", 0),
    session("c", 1, 2, { ...usual, satisfaction: "Neutral" }),
    session("d", 1, 4, rating),
    session("e", 3, 2),
  ];
  expect(observe(sessions)).toMatchObject({
    name: "Easy",
    metric: "satisfied",
    text: "You felt satisfied after 2 of the 3 rated workouts with a low average HR zone.",
  });
  expect(observe(sessions, 7)).toEqual(observe(sessions));
});
test("selects the most rated group first and reports a strict difficulty majority", () => {
  const sessions = [
    easy("a", 0),
    easy("b", 1),
    easy("c", 2),
    ...[0, 1, 2, 3].map((d) =>
      session("h" + d, d, 4, d === 3 ? usual : rating),
    ),
  ];
  expect(observe(sessions)).toMatchObject({
    name: "Hard",
    metric: "harder",
    text: "3 of the 4 rated workouts with a high average HR zone felt harder than expected.",
  });
  sessions[3].rating = usual;
  expect(observe(sessions).metric).toBe("satisfied");
});

function physiology(bands, changes, horizon = 1) {
  const history = [];
  const matches = [];
  const sessions = [];
  bands.forEach((levels, i) => {
    const d = i * 8;
    matches.push({ date: date(d) });
    history.push({ date: date(d), hrv: 100, resting: null });
    if (changes[i] != null)
      history.push({
        date: date(d + horizon),
        hrv: 100 + changes[i],
        resting: null,
      });
    levels.forEach((level, j) => sessions.push(session(i + "-" + j, d, level)));
  });
  const result = outcomes(matches, history, date(bands.length * 8), horizon);
  return trainingHrvComparison(trainingSummary(result, sessions), horizon);
}

test("compares eligible intensity groups by paired days, counting double sessions once", () => {
  const bands = [[2, 2], [2], [2], [2], [3], [3], [3], [undefined], [], []];
  const result = physiology(bands, [4, 8, 2, 6, 40, 40, 40, 60, 8, 9]);
  expect(result.text).toBe("Average HRV change the next morning · 7 days");
  expect(result.bars.map((b) => [b.name, b.paired, b.extent])).toEqual([
    ["Easy", 4, 6.25],
    ["Moderate", 3, 50],
  ]);
});
test("shared scale covers all measured groups, zero and negative changes", () => {
  const result = physiology(
    [[2], [2], [2], [3], [3], [3], [4], [4], [4], [], [], []],
    [8, 8, 8, 0, 0, 0, -4, -4, -4, 2, 2, 2],
    3,
  );
  expect(result.text).toContain("3 days later ·");
  expect(result.bars.map((b) => [b.label, b.value, b.extent])).toEqual([
    ["low average HR zone", "+8 ms", 50],
    ["moderate average HR zone", "0 ms", 0],
    ["high average HR zone", "-4 ms", 25],
    ["No workout recorded", "+2 ms", 12.5],
  ]);
});
test("all zero means have finite empty bars", () => {
  const result = physiology(
    [[2], [2], [2], [3], [3], [3]],
    [1, 0, -1, 0, 0, 0],
  );
  expect(result.text).toContain("Average HRV change");
  expect(result.bars.map((b) => b.extent)).toEqual([0, 0]);
});
test("sparse pairs, mixed and unclear days stay in details", () => {
  expect(
    physiology(
      [
        [2],
        [2],
        [2],
        [2, 4],
        [2, 4],
        [2, 4],
        [undefined],
        [undefined],
        [undefined],
        [],
        [],
      ],
      [2, 3, null, 4, 10, 5, 6, 8, 2, 1, 1],
    ),
  ).toBeNull();
});
test("a single eligible group keeps its sentence without a chart", () => {
  expect(physiology([[3], [3], [3]], [-2, 2, 0], 7)).toEqual({
    text: "Across 3 days with a moderate average HR zone, HRV was unchanged on average 7 days later.",
    bars: [],
  });
  expect(physiology([[], [], []], [-2, -3, -4]).text).toBe(
    "Across 3 days with no recorded workout, HRV was 3 ms lower on average the next morning.",
  );
});

test("switching horizons rechecks coverage for the same matched dates", () => {
  const matches = Array.from({ length: 6 }, (_, i) => ({ date: date(i * 8) }));
  const sessions = matches.map((_, i) =>
    session(String(i), i * 8, i < 3 ? 2 : 3),
  );
  const history = matches.flatMap((_, i) =>
    [0, 1, 3, 7].map((h) => ({
      date: date(i * 8 + h),
      hrv: h === 7 || (h === 3 && i === 5) ? null : 50 + h,
      resting: null,
    })),
  );
  const compare = (h) =>
    trainingHrvComparison(
      trainingSummary(outcomes(matches, history, date(48), h), sessions),
      h,
    );
  expect(compare(1).bars).toHaveLength(2);
  expect(compare(3).bars).toHaveLength(0);
  expect(compare(3).text).toContain("3 days with a low average HR zone");
  expect(compare(7)).toBeNull();
});

test("count groups retain mixed and unclassified days and count each UUID once", () => {
  const a = session("a", 0, undefined);
  const groups = workoutCountSummary(report(4), [
    a,
    a,
    session("b", 1, 2),
    session("c", 1, 4),
    session("d", 1, undefined),
    session("e", 2, 3),
    session("outside", 5, 2),
  ]);
  expect(groups.map((g) => [g.name, g.days, g.paired, g.mean])).toEqual([
    ["No workouts found", 1, 0, null],
    ["1 workout", 2, 1, 12],
    ["2+ workouts", 1, 1, -8],
  ]);
});
test("matched days are partitioned by workout count regardless of intensity", () => {
  const history = Array.from({ length: 13 }, (_, i) => ({
    date: date(i),
    hrv: 60 + i,
    resting: null,
  }));
  const matches = history.slice(0, 9);
  const sessions = matches.flatMap((_, i) =>
    Array.from({ length: i % 3 }, (_, j) => session(i + "-" + j, i, undefined)),
  );
  const compare = (h) =>
    workoutCountSummary(outcomes(matches, history, date(13), h), sessions);
  for (const h of [1, 3]) {
    const groups = compare(h);
    expect(groups.map((g) => g.days)).toEqual([3, 3, 3]);
    expect(
      trainingHrvComparison(groups, h).bars.map((b) => [
        b.label,
        b.paired,
        b.delta,
      ]),
    ).toEqual([
      ["No workout recorded", 3, h],
      ["1 workout", 3, h],
      ["2+ workouts", 3, h],
    ]);
  }
  expect(compare(7).map((g) => g.paired)).toEqual([2, 2, 2]);
  expect(trainingHrvComparison(compare(7), 7)).toBeNull();
});
test("an overnight session belongs to its local start day across DST", () => {
  const late = {
    ...session("late", 0, undefined),
    start: date(1) - 60000,
    end: date(1) + 60000,
  };
  const second = {
    ...session("early", 1, 2),
    start: date(2) - 60000,
    end: date(2),
  };
  const groups = workoutCountSummary(report(2), [late, second]);
  expect(groups).toHaveLength(1);
  expect(groups[0]).toMatchObject({
    name: "1 workout",
    days: 2,
    paired: 2,
    mean: 2,
  });
  expect(
    trainingHrvComparison([{ ...groups[0], paired: 3, days: 3 }], 1).text,
  ).toContain("3 days with one recorded workout");
});

test("the two ratings overlap only on the same unique workout in the selected intensity", () => {
  const first = {
    ...session("a", 0, 4, rating),
    estimated: true,
    note: "private",
  };
  const observed = observe([
    first,
    first,
    session("b", 0, 4, { ...rating, satisfaction: "Neutral" }),
    session("c", 1, 4, usual),
    session("d", 2, 4, {
      satisfaction: "Disappointed",
      difficulty: "Easier than expected",
    }),
    { ...session("e", 2, 4), estimated: true },
    session("unknown", 2, undefined, rating),
    session("other", 0, 1, rating),
    session("outside", 5, 4, rating),
  ]);
  expect(observed).toMatchObject({
    name: "Hard",
    metric: "satisfied",
    count: 2,
    total: 4,
    ratedDays: 3,
    classifiedSessions: 5,
    withoutRating: 1,
    ratedWithEstimatedIntensity: 1,
    satisfaction: { Satisfied: 2, Neutral: 1, Disappointed: 1 },
    difficulty: {
      "Harder than expected": 2,
      "As expected": 1,
      "Easier than expected": 1,
    },
    harderAndSatisfied: 1,
  });
  expect(observed.sessions.map((s) => s.id)).toEqual(["a", "b", "c", "d"]);
  expect(JSON.stringify(observed)).not.toContain("private");
});

test("Daily and details agree on both dimensions when only details classify unrated sessions", () => {
  const sessions = [easy("a", 0), easy("b", 1), session("c", 1, 2, rating)];
  const daily = workoutObservation(
    trainingSummary(report(4), sessions),
    "ratedOnly",
  );
  const detailed = observe([...sessions, session("d", 3, 2)]);
  expect(detailed).toEqual({
    ...daily,
    classifiedSessions: 4,
    withoutRating: 1,
  });
  expect(daily.classifiedSessions).toBeNull();
  expect(daily.withoutRating).toBeNull();
});

test("the headline distinguishes estimated zones from a workout rating", () => {
  const sample = [0, 1, 2].map((d) => ({
    ...easy(String(d), d),
    estimated: d === 1,
  }));
  expect(observe(sample).text).toContain("Some HR zones were estimated.");
});
