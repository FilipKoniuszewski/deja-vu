import { expect, test } from "bun:test";
import { dailyPreview } from "../dailyReport";
import { hrvObservation } from "../hrvObservation";
import { outcomes } from "../outcomes";
import { reportObservations } from "../reportObservations";

const day = (i) => +new Date(2026, 2, 28 + i);
function example() {
  // Synthetic SDNN in ms. Each row has its own prior mean and two nights.
  const data = [
    [100, 120, 110],
    [80, 104, 84],
    [120, 144, 126],
  ];
  const matches = data.map(([hrvBaseline], i) => ({
    date: day(2 * i),
    hrvBaseline,
  }));
  const history = data.flatMap(([, before, after], i) => [
    { date: day(2 * i), hrv: before, count: 4 },
    { date: day(2 * i + 1), hrv: after, count: 3 },
  ]);
  const sessions = matches.map(({ date }, i) => ({
    id: String(i),
    start: date,
    end: date + 3600000,
  }));
  const summaries = new Map(sessions.map((s) => [s.start, [s]]));
  const result = { matches };
  const entry = { search: { result, history }, summaries };
  const reference = day(6);
  return { matches, history, sessions, entry, reference };
}

test("Daily and details agree when every reading falls but the next mean deviation stays positive", () => {
  const { matches, history, sessions, entry, reference } = example();
  const report = outcomes(matches, history, reference, 1);
  const [fact] = reportObservations({ report, sessions });
  expect(fact).toMatchObject({
    context: "1 workout",
    metric: "hrv",
    unit: "ms",
    horizon: 1,
    total: 3,
    lower: 3,
    higher: 0,
    unchanged: 0,
    mean: -16,
    baselineCount: 3,
    baseline: {
      count: 3,
      before: expect.closeTo(70 / 3),
      after: expect.closeTo(20 / 3),
    },
    estimatedLoad: false,
  });
  expect(
    fact.pairs.map((p) => [
      p.date,
      p.followUp,
      p.relativeHrv.baseline,
      p.before,
      p.after,
      p.change,
    ]),
  ).toEqual([
    [day(0), day(1), 100, 120, 110, -10],
    [day(2), day(3), 80, 104, 84, -20],
    [day(4), day(5), 120, 144, 126, -18],
  ]);
  expect(dailyPreview(entry, reference)).toMatchObject({
    recovery:
      "After days with one recorded workout, your HRV was lower the next morning in 3 of 3 comparisons.",
    averageHrv: "−16 ms",
    nextVsPrior: "+6.7%",
    baseline: fact.baseline,
  });
});

test("incomplete baselines keep counts and signed changes without a relative headline", () => {
  const { matches, history, reference, entry } = example();
  matches[0].hrvBaseline = null;
  history[1].hrv = 120;
  history[3].hrv = 122;
  const { rows } = outcomes(matches, history, reference, 1);
  const loads = new Map(
    matches.map(({ date }, i) => [
      date,
      { name: "Low load", estimated: i === 1 },
    ]),
  );
  const fact = hrvObservation(rows, "Low load", 1, loads);
  expect(fact).toMatchObject({
    total: 3,
    lower: 1,
    unchanged: 1,
    higher: 1,
    mean: 0,
    baselineCount: 2,
    baseline: null,
    estimatedLoad: true,
  });
  expect(fact.pairs.map((p) => p.estimatedLoad)).toEqual([false, true, false]);
  expect(hrvObservation(rows, "1 workout", 1, loads).estimatedLoad).toBe(false);
  expect(dailyPreview(entry, reference).nextVsPrior).toBeUndefined();
  expect(dailyPreview(entry, reference).averageHrv).toBe("0 ms");
});

test("partial nights and the reference morning cannot complete a three-pair observation", () => {
  const { matches, history, reference } = example();
  const observe = (cutoff) =>
    hrvObservation(
      outcomes(matches, history, cutoff, 1).rows,
      "All matched days",
      1,
    );
  expect(observe(day(5))).toBeNull();
  history[1].partial = true;
  expect(observe(reference)).toBeNull();
});
