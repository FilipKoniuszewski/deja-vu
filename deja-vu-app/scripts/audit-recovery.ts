// Deterministic negative control. No phone data, network or workout effect.
import { compareMornings, historyDays } from "../src/recall/compare";
import { outcomes, reportHistory } from "../src/recall/outcomes";
import { baselineContext } from "../src/recall/baselineContext";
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
}));
for (let run = 0; run < runs; run++) {
  const history = Array.from({ length: historyDays + baselineDays }, (_, i) =>
    morning(-1 - i, 80 + Math.floor(draw() * 41)),
  );
  for (const s of scenarios) {
    const { matches } = compareMornings(morning(0, s.start), history)!;
    const report = outcomes(matches, reportHistory(history), date, 1);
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
