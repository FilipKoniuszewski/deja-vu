import { expect, test } from "bun:test";
import { localDay } from "../../checkin/morning";
import { readReportMornings, recoverySummary, restedText } from "../recovery";
import { outcomes } from "../outcomes";

const date = (i, h = 0) => +new Date(2026, 2, 28 + i, h);
const matches = (...days) => days.map((i) => ({ date: date(i) }));
const base = { energy: 3, motivation: 3, soreness: 3, rested: 3 };
const stamp = (i, h) => new Date(date(i, h)).toISOString();
const entry = (i, h = 8) => ({
  status: "saved",
  scores: base,
  recordedAt: stamp(i, 7),
  updatedAt: stamp(i, h),
  note: "private",
});
const key = (i) => localDay(new Date(date(i)));
test("reads exact local offsets across DST once and excludes reference and later days", async () => {
  const seen = [];
  const { scores } = await readReportMornings(
    matches(0, 1),
    date(7),
    new AbortController().signal,
    async (k) => {
      seen.push(k);
      return entry([0, 1, 2, 3, 4].find((i) => key(i) === k));
    },
  );
  expect(seen.sort()).toEqual([0, 1, 2, 3, 4].map(key));
  expect(scores.size).toBe(5);
  expect(scores.get(date(2))).toEqual(base);
});
test("only saved on-date scores last edited by noon qualify", async () => {
  const data = new Map([
    [key(0), entry(0, 12)],
    [key(1), { status: "skipped" }],
    [key(3), entry(3, 13)],
    [key(7), entry(6)],
  ]);
  const { scores } = await readReportMornings(
    matches(0, 2),
    date(10),
    new AbortController().signal,
    async (k) => data.get(k) ?? null,
  );
  expect([...scores.keys()]).toEqual([date(0)]);
});
test("aborting stops further batches and read errors remain retryable", async () => {
  const controller = new AbortController();
  let calls = 0;
  const results = await readReportMornings(
    matches(0, 1, 2, 3, 4),
    date(15),
    controller.signal,
    async () => {
      calls++;
      controller.abort();
      return entry(0);
    },
  );
  expect(calls).toBeLessThanOrEqual(8);
  expect(results.scores.size).toBe(0);
  await expect(
    readReportMornings(
      matches(0),
      date(2),
      new AbortController().signal,
      async () => {
        throw Error("unavailable");
      },
    ),
  ).rejects.toThrow("unavailable");
});
test("pairs are independent of HRV, keep exact offsets and reverse soreness", () => {
  const scores = new Map([
    [date(0), base],
    [date(3), { ...base, energy: 5, motivation: 2, soreness: 1 }],
  ]);
  const summary = (h, ref = 8) =>
    recoverySummary(outcomes(matches(0, 2), [], date(ref), h), scores);
  expect(summary(1).total).toBe(0);
  expect(summary(3, 3).total).toBe(0);
  expect(
    summary(3).metrics.map((m) => [m.metric, m.better, m.same, m.worse]),
  ).toEqual([
    ["energy", 1, 0, 0],
    ["soreness", 1, 0, 0],
    ["motivation", 0, 0, 1],
    ["rested", 0, 1, 0],
  ]);
  expect(restedText(summary(3).rested, 3)).toBeNull();
});
test("counts each matched day once with separate minimums per load group", () => {
  const names = [
    "High load",
    "High load",
    "High load",
    "Typical load",
    "Typical load",
    "Incomplete",
    "Incomplete",
    "Incomplete",
    "No workouts found",
    "No workouts found",
    "No workouts found",
  ];
  const days = names.map((_, i) => 2 * i);
  const loads = new Map(days.map((i, j) => [date(i), { name: names[j] }]));
  const scores = new Map(
    days.flatMap((i) => [
      [date(i), base],
      [date(i + 1), { ...base, rested: i < 4 ? 2 : 3 }],
    ]),
  );
  const report = outcomes(matches(...days), [], date(25), 1);
  const summary = recoverySummary(report, scores, loads);
  expect(summary.total).toBe(11);
  expect(summary.byLoad.map((g) => g.name)).toEqual([
    "High load",
    "No workouts found",
  ]);
  expect(restedText(summary.byLoad[0], 1)).toContain(
    "less rested the next morning in 2 of 3",
  );
  expect(restedText(summary.rested, 1)).toContain("equally rested");
  expect(recoverySummary(report, scores).byLoad).toEqual([]);
});
test("no majority claim for ties or sparse samples", () => {
  expect(restedText({ better: 2, same: 0, worse: 0, total: 2 }, 1)).toBeNull();
  expect(restedText({ better: 2, same: 0, worse: 2, total: 4 }, 7)).toContain(
    "7 days later varied",
  );
});
test("one unreadable entry leaves other dates and their paired observations intact", async () => {
  const { scores, notes } = await readReportMornings(
    matches(0, 2, 4, 6),
    date(8),
    new AbortController().signal,
    async (k) => {
      const i = [0, 1, 2, 3, 4, 5, 6, 7].find((i) => key(i) === k);
      if (i === 2) throw Error("Invalid stored check-in");
      return entry(i);
    },
    [1],
  );
  expect(scores.has(date(2))).toBe(false);
  expect(notes.has(date(2))).toBe(false);
  expect(
    recoverySummary(outcomes(matches(0, 2, 4, 6), [], date(8), 1), scores)
      .total,
  ).toBe(3);
});

test("each field keeps its own raw scores and direction across the spring clock change", () => {
  const report = outcomes(matches(0, 4, 8, 12, 16), [], date(19), 3);
  const scores = new Map(
    [0, 4, 8, 12, 16].map((i) => [date(i), { ...base, soreness: 4 }]),
  );
  scores.set(date(3), {
    ...base,
    energy: 2,
    motivation: 5,
    soreness: 2,
    note: "private",
  });
  scores.set(date(7), { ...base, energy: 4, motivation: 3, soreness: 4 });
  scores.set(date(11), { ...base, energy: 3, motivation: 2, soreness: 5 });
  scores.set(date(19), base);
  const { metrics } = recoverySummary(report, scores);
  for (const item of metrics) {
    expect(item).toMatchObject({
      context: "All matched days",
      horizon: 3,
      total: 3,
      inRangeDays: 4,
      unpairedDays: 1,
    });
    expect(item.pairs.map((p) => p.followUp)).toEqual([
      date(3),
      date(7),
      date(11),
    ]);
  }
  const [energy, soreness, motivation, rested] = metrics;
  expect(soreness.pairs[0]).toEqual({
    date: date(0),
    followUp: date(3),
    before: 4,
    after: 2,
    change: -2,
    estimatedLoad: false,
  });
  expect(soreness).toMatchObject({
    lowerIsBetter: true,
    better: 1,
    same: 1,
    worse: 1,
  });
  expect(energy.pairs.map((p) => p.change)).toEqual([-1, 1, 0]);
  expect(motivation.pairs.map((p) => p.change)).toEqual([2, 0, -1]);
  expect(rested.same).toBe(3);
  scores.get(date(3)).energy = 5;
  expect(energy.pairs[0].after).toBe(2);
  expect(JSON.stringify(metrics)).not.toContain("private");
});

test("load evidence includes only estimates with an eligible pair at the chosen horizon", () => {
  const report = outcomes(matches(0, 1, 2, 3, 4, 5), [], date(12), 7);
  const loads = new Map(
    [0, 1, 2, 3, 4, 5].map((i) => [
      date(i),
      {
        name: i === 4 ? "Low load" : "High load",
        estimated: i !== 1 && i !== 2,
      },
    ]),
  );
  const scores = new Map(
    [0, 1, 2, 3, 4, 5, 7, 8, 9, 11, 12].map((i) => [
      date(i),
      {
        ...base,
        energy: i >= 7 ? 1 : 3,
        motivation: i >= 7 ? 5 : 3,
        soreness: i >= 7 ? 2 : 3,
      },
    ]),
  );
  const summary = recoverySummary(report, scores, loads);
  expect(summary.byLoad).toHaveLength(1);
  const [energy, soreness, motivation] = summary.byLoad[0].metrics;
  expect(energy).toMatchObject({
    context: "High load",
    horizon: 7,
    total: 3,
    inRangeDays: 4,
    unpairedDays: 1,
    estimatedLoad: true,
    worse: 3,
  });
  expect(energy.pairs.map((p) => p.estimatedLoad)).toEqual([
    true,
    false,
    false,
  ]);
  expect(soreness.better).toBe(3);
  expect(motivation.better).toBe(3);
  expect(summary.metrics[0].estimatedLoad).toBe(false);
  loads.get(date(0)).estimated = false;
  expect(
    recoverySummary(report, scores, loads).byLoad[0].metrics[0].estimatedLoad,
  ).toBe(false);
});
