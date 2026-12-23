import type { Scores } from "../checkin/morning";
import { shiftDay } from "../health/dayNavigation";
import type { Match } from "./morningDifferences";
import type { Outcomes } from "./outcomes";
import { band, type SessionOutcome } from "./trainingSummary";

export type ExplorerDay = {
  date: number;
  sleep: number;
  hrv: number;
  resting: number | null;
  nextHrv: number | null;
  nextResting: number | null;
  energy?: number;
  nextEnergy?: number;
  note?: string;
  workouts: {
    sport: string;
    seconds: number;
    intensity?: string;
    rating?: string;
    satisfaction?: string;
    note?: string;
  }[];
};

// Only sort the display copy. The report and its source dates keep the search order.
export function explorerDays(
  matches: readonly Pick<Match, "date" | "hrv" | "minutes">[],
  report: Outcomes,
  sessions: readonly SessionOutcome[],
  entries?: {
    scores: ReadonlyMap<number, Scores>;
    notes: ReadonlyMap<number, string>;
  },
): ExplorerDay[] {
  const unique = [...new Map(sessions.map((w) => [w.id, w])).values()].sort(
    (a, b) => a.start - b.start,
  );
  return matches
    .map(({ date, hrv, minutes }, i) => {
      const row = report.rows[i];
      const next = shiftDay(date, 1);
      return {
        date,
        hrv,
        sleep: minutes,
        resting: row.resting?.before ?? null,
        nextHrv: row.hrv?.after ?? null,
        nextResting: row.resting?.after ?? null,
        energy: entries?.scores.get(date)?.energy,
        nextEnergy: row.inRange ? entries?.scores.get(next)?.energy : undefined,
        note: entries?.notes.get(date),
        workouts: unique
          .filter((w) => w.start >= date && w.start < next)
          .map((w) => {
            const level = band(w.mean);
            return {
              sport: w.activity,
              seconds: w.seconds ?? Math.round((w.end - w.start) / 1000),
              intensity:
                level === "Unclassified"
                  ? undefined
                  : (w.estimated ? "Est. " : "") + level,
              rating: w.rating?.difficulty,
              satisfaction: w.rating?.satisfaction,
              note: w.note,
            };
          }),
      };
    })
    .sort((a, b) => b.date - a.date);
}

export function sportGroups(days: readonly ExplorerDay[]) {
  const counts = new Map<string, number>();
  for (const day of days)
    for (const w of day.workouts)
      counts.set(w.sport, (counts.get(w.sport) ?? 0) + 1);
  const groups = [...counts]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
  if (groups.length <= 4) return groups;
  return [
    ...groups.slice(0, 3),
    {
      name: "Other sports",
      count: groups.slice(3).reduce((sum, g) => sum + g.count, 0),
    },
  ];
}

export function explorerMetrics(days: readonly ExplorerDay[]) {
  const metrics: ("Next HRV" | "Next energy" | "Satisfaction")[] = [];
  if (days.some((d) => d.nextHrv != null)) metrics.push("Next HRV");
  if (days.some((d) => d.nextEnergy != null)) metrics.push("Next energy");
  if (days.some((d) => d.workouts.some((w) => w.satisfaction)))
    metrics.push("Satisfaction");
  return metrics;
}
