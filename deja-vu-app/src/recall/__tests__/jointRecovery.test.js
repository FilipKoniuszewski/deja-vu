import { expect, test } from "bun:test";
import { dailyPreview } from "../dailyReport";
import { jointRecovery } from "../jointRecovery";
import { outcomes } from "../outcomes";
import { recoverySummary } from "../recovery";
import { reportObservations } from "../reportObservations";

const date = (i) => +new Date(2026, 2, 28 + i);
const base = { energy: 3, rested: 3, motivation: 3, soreness: 3 };
function fixture() {
  const matches = [0, 2, 4, 6, 8].map((i) => ({
    date: date(i),
    hrvBaseline: i === 6 ? null : 100,
  }));
  const scores = new Map();
  const history = [];
  for (const [i, before, after, rested] of [
    [0, 120, 110, 2],
    [2, 100, 100, 3],
    [4, 80, 90, 4],
    [6, 85, 110, 2],
    [8, 110, 105, 4],
  ]) {
    history.push(
      { date: date(i), hrv: before, resting: null },
      { date: date(i + 1), hrv: after, resting: null },
    );
    scores.set(date(i), base);
    scores.set(date(i + 1), { ...base, rested, soreness: rested });
  }
  const report = outcomes(matches, history, date(9), 1);
  const result = { matches };
  const entry = {
    search: { result, history },
    summaries: null,
    personal: { result, scores },
  };
  return { scores, report, entry };
}

test("Daily and details separate HRV direction from final position relative to baseline", () => {
  const { scores, report, entry } = fixture();
  const hrv = reportObservations({ scores, report }).find(
    (o) => o.metric === "hrv",
  );
  expect(dailyPreview(entry, date(9)).joint).toEqual(hrv.joint);
  expect(hrv.joint).toHaveLength(4);
  const rested = hrv.joint.find((o) => o.metric === "rested");
  expect(rested).toMatchObject({
    total: 4,
    baselineCount: 3,
    hrvOnly: 0,
    ratingOnly: 0,
    byChange: {
      higher: { better: 1, worse: 1 },
      lower: { worse: 1 },
      unchanged: { same: 1 },
    },
    byBaseline: { above: { worse: 1 }, at: { same: 1 }, below: { better: 1 } },
  });
  expect(rested.pairs[0].hrv.followUp).toBe(date(1));
  expect(rested.pairs[0].hrv.change).toBe(-10);
  expect(rested.pairs[0].rating.change).toBe(-1);
  expect(
    hrv.joint.find((o) => o.metric === "soreness").byBaseline.above.better,
  ).toBe(1);
  expect(
    hrv.joint.find((o) => o.metric === "energy").byChange.higher.same,
  ).toBe(2);
});

test("independent three-pair summaries may overlap on just two dates", () => {
  const { scores, report } = fixture();
  scores.delete(date(1));
  report.rows[1].hrv = null;
  const loads = new Map(
    report.rows.map(({ date }, i) => [
      date,
      { name: "Low load", estimated: i < 2 },
    ]),
  );
  const [felt, hrv] = reportObservations({ scores, report, loads });
  expect(felt.total).toBe(3);
  expect(hrv.total).toBe(3);
  expect(hrv.estimatedLoad).toBe(true);
  const joint = hrv.joint.find((o) => o.metric === "rested");
  expect(joint).toMatchObject({
    context: "Low load",
    total: 2,
    baselineCount: 1,
    hrvOnly: 1,
    ratingOnly: 1,
    estimatedLoad: false,
  });
  expect(joint.pairs.map((p) => p.rating.date)).toEqual([date(4), date(6)]);
});

test("never join across contexts, horizons or mismatched follow-up dates", () => {
  const { scores, report } = fixture();
  const [, hrv] = reportObservations({ scores, report });
  const rating = recoverySummary(report, scores).rested;
  expect(jointRecovery(hrv, { ...rating, context: "1 workout" })).toBeNull();
  expect(jointRecovery(hrv, { ...rating, horizon: 3 })).toBeNull();
  const shifted = rating.pairs.map((p) => ({ ...p, followUp: p.followUp + 1 }));
  expect(jointRecovery(hrv, { ...rating, pairs: shifted })).toBeNull();
  expect(jointRecovery(hrv, { ...rating, pairs: [] })).toBeNull();
});

test("without prior averages the shared raw changes remain available", () => {
  const { scores, report } = fixture();
  for (const row of report.rows) row.relativeHrv = null;
  const [, hrv] = reportObservations({ scores, report });
  for (const joint of hrv.joint) {
    expect(joint.total).toBe(4);
    expect(joint.baselineCount).toBe(0);
    expect(
      Object.values(joint.byBaseline)
        .flatMap(Object.values)
        .every((n) => n === 0),
    ).toBe(true);
  }
});

test("Daily highlights a unique half, keeps ties separate and ignores incomplete reads", () => {
  const { entry, scores } = fixture();
  const preview = () => dailyPreview(entry, date(9));
  const history = entry.search.history;
  expect(preview().recovery).not.toContain("both measures");
  history[1].hrv = 125;
  expect(preview().recovery).toBe(
    "Your HRV rose and you felt less rested in 2 of 4 comparisons with both measures.",
  );
  expect(preview().hrvPairCount).toBeUndefined();
  entry.personal.incomplete = true;
  expect(preview().recovery).not.toContain("both measures");
  entry.personal.incomplete = false;
  history[3].hrv = 105;
  scores.set(date(3), { ...base, rested: 4 });
  expect(preview().recovery).not.toContain("both measures");
  scores.delete(date(3));
  expect(preview().recovery).toContain("2 of 3 comparisons with both measures");
  expect(preview().hrvPairCount).toBe(4);
  expect(preview().averageHrv).toBe("+11.3 ms");
  scores.delete(date(5));
  expect(preview().recovery).not.toContain("both measures");
});

test("unchanged pairs count and sparse shared evidence stays separate", () => {
  const { entry, scores } = fixture();
  const preview = () => dailyPreview(entry, date(17));
  for (const i of [0, 2, 4]) {
    entry.search.history[i + 1].hrv = entry.search.history[i].hrv;
    scores.set(date(i + 1), base);
  }
  expect(preview().recovery).toContain(
    "HRV was unchanged and you felt just as rested in 3 of 5",
  );
  scores.delete(date(7));
  scores.delete(date(9));
  entry.search.result.matches.push({ date: date(10) }, { date: date(12) });
  expect(preview().recovery).not.toContain("both measures");
});
