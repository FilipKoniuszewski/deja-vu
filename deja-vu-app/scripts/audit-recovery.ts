// Deterministic negative control. No phone data, network or workout effect.
import { compareMornings, historyDays } from "../src/recall/compare";
import { outcomes, reportHistory } from "../src/recall/outcomes";
import { baselineContext } from "../src/recall/baselineContext";
import { reportContextV2 } from "../src/recall/reportContextV2";
import { omittedRecovery } from "../src/recall/omittedRecovery";
import { shiftDay } from "../src/health/dayNavigation";
import { baselineDays } from "../src/health/baseline";

const date = +new Date(2026, 11, 1);
const runs = 100;
let state = 9173;
function draw() {
  state = (Math.imul(1664525, state) + 1013904223) >>> 0;
  return state / 2 ** 32;
}
function morning(offset: number, hrv: number) {
  return {
    date: shiftDay(date, offset),
    hrv,
    minutes: 420,
    count: 5,
    partial: false,
  };
}
const scenarios = [80, 100, 120].map((start) => ({
  start,
  matched: 0,
  pairs: 0,
  before: 0,
  after: 0,
  lower: 0,
  relative: 0,
  falls: 0,
  rises: 0,
  omitted: 0,
  endpoints: 0,
}));
for (let run = 0; run < runs; run++) {
  const history = Array.from({ length: historyDays + baselineDays }, (_, i) =>
    morning(-1 - i, 80 + Math.floor(draw() * 41)),
  );
  for (const s of scenarios) {
    const reference = morning(0, s.start);
    const { matches } = compareMornings(reference, history)!;
    const readings = reportHistory(history);
    const report = outcomes(matches, readings, date, 1);
    const baseline = baselineContext(report.rows);
    if (!baseline || baseline.count !== report.hrv.count)
      throw Error("Incomplete synthetic control");
    s.matched += matches.length;
    s.relative += baseline.after * baseline.count;
    for (const { hrv } of report.rows) {
      if (!hrv) continue;
      s.pairs++;
      s.before += hrv.before;
      s.after += hrv.after;
      if (hrv.change < 0) s.lower++;
    }
    // Simulate the same verified omission for every history. Count the
    // phone's additions separately from the direction of individual pairs.
    const snapshot = reportContextV2(
      {
        reference: { ...reference, resting: null },
        week: null,
        matches,
        history: readings,
        entries: new Map([[date, { status: "skipped" }]]),
        sessions: [],
      },
      { reports: true, notes: false },
    );
    if (!snapshot) throw Error("Missing synthetic context");
    const addition = omittedRecovery(
      { trace: { recovery: "omitted" }, limited: true },
      "Today\n\nNo close comparison stood out.",
      snapshot.context,
      snapshot.localDates,
      date,
    );
    if (!addition) s.omitted++;
    else if (addition.text.includes("HRV was lower")) s.falls++;
    else if (addition.text.includes("HRV was higher")) s.rises++;
    else throw Error("Unexpected synthetic recovery text");
    if (addition?.text.includes("prior 28-day baseline")) s.endpoints++;
  }
}
console.table(
  scenarios.map((s) => ({
    reference: s.start,
    matches: s.matched,
    pairs: s.pairs,
    start: (s.before / s.pairs).toFixed(2),
    next: (s.after / s.pairs).toFixed(2),
    change: ((s.after - s.before) / s.pairs).toFixed(2),
    lowerPct: ((100 * s.lower) / s.pairs).toFixed(1),
    nextVsPriorPct: (s.relative / s.pairs).toFixed(2),
  })),
);
console.log("Local Recovery additions per " + runs + " simulated omissions");
console.table(
  scenarios.map(({ start, falls, rises, omitted, endpoints }) => ({
    reference: start,
    falls,
    rises,
    omitted,
    endpoints,
  })),
);
