import { shiftDay } from "../health/dayNavigation";
import type { LoadRecord } from "../health/recentLoad";
import type { Outcomes } from "./outcomes";

export const loadWindow = 42;
export const minimumTrainingDays = 12;
const bands = [
  "No workouts found",
  "Low load",
  "Typical load",
  "High load",
] as const;
export type LoadBand = (typeof bands)[number];
type DayLoad = { points: number; estimated: boolean };
type Result =
  | { name: LoadBand; estimated: boolean; previousWeek?: number }
  | { name: "Incomplete" | "Insufficient history" };

function quartile(sorted: number[], fraction: number) {
  const pos = (sorted.length - 1) * fraction;
  const i = Math.floor(pos);
  return sorted[i] + (sorted[Math.ceil(pos)] - sorted[i]) * (pos - i);
}

export function dailyTotals(records: readonly (LoadRecord & { id: string })[]) {
  const totals = new Map<number, DayLoad | null>();
  const seen = new Set<string>();
  for (const r of records) {
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    const date = new Date(r.start).setHours(0, 0, 0, 0);
    const total = totals.get(date);
    if (total === null) continue;
    if (
      r.points === null ||
      !Number.isFinite(r.points) ||
      r.points <= 0 ||
      r.end > shiftDay(date, 1)
    ) {
      totals.set(date, null);
      continue;
    }
    totals.set(date, {
      points: (total?.points ?? 0) + r.points,
      estimated: !!(total?.estimated || r.estimated),
    });
  }
  return totals;
}

export function classifyDailyLoads(
  dates: readonly number[],
  records: readonly (LoadRecord & { id: string })[],
) {
  const totals = dailyTotals(records);
  const results = new Map<number, Result>();
  for (const date of dates) {
    const today = totals.get(date);
    if (today === undefined) {
      results.set(date, { name: "No workouts found", estimated: false });
      continue;
    }
    if (today === null) {
      results.set(date, { name: "Incomplete" });
      continue;
    }
    const prior: number[] = [];
    let estimated = today.estimated;
    let previousWeek = 0,
      incompleteWeek = false;
    for (let i = 1; i <= loadWindow; i++) {
      const day = totals.get(shiftDay(date, -i));
      if (i <= 7) {
        if (day === null) incompleteWeek = true;
        else if (day) previousWeek += day.points;
      }
      if (!day) continue;
      prior.push(day.points);
      estimated ||= day.estimated;
    }
    if (prior.length < minimumTrainingDays) {
      results.set(date, { name: "Insufficient history" });
      continue;
    }
    prior.sort((a, b) => a - b);
    const name =
      today.points < quartile(prior, 0.25)
        ? "Low load"
        : today.points > quartile(prior, 0.75)
          ? "High load"
          : "Typical load";
    results.set(date, {
      name,
      estimated,
      previousWeek:
        !incompleteWeek && previousWeek > 0 ? previousWeek : undefined,
    });
  }
  return results;
}

export function dailyLoadSummary(
  report: Outcomes,
  loads: ReadonlyMap<number, Result>,
) {
  const groups = bands.map((name) => ({ name, days: 0, paired: 0, change: 0 }));
  let incomplete = 0,
    insufficient = 0,
    estimated = 0;
  for (const row of report.rows) {
    const load = loads.get(row.date);
    if (!load || load.name === "Incomplete") {
      incomplete++;
      continue;
    }
    if (load.name === "Insufficient history") {
      insufficient++;
      continue;
    }
    const group = groups.find((g) => g.name === load.name)!;
    group.days++;
    if ("estimated" in load && load.estimated) estimated++;
    if (row.hrv) {
      group.paired++;
      group.change += row.hrv.change;
    }
  }
  return {
    incomplete,
    insufficient,
    estimated,
    groups: groups
      .filter((g) => g.days)
      .map((g) => ({ ...g, mean: g.paired ? g.change / g.paired : null })),
  };
}
