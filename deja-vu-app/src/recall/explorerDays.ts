import type { Scores } from "../checkin/morning";
import type { Satisfaction } from "../checkin/workout";
import { shiftDay } from "../health/dayNavigation";
import type { Match } from "./morningDifferences";
import type { Outcomes } from "./outcomes";
import { averageZoneLabel, band, type SessionOutcome } from "./trainingSummary";

export type ExplorerDay = {
  date: number;
  sleep: number;
  hrv: number;
  resting: number | null;
  nextHrv: number | null;
  nextResting: number | null;
  scores?: Scores;
  nextScores?: Scores;
  note?: string;
  workouts: {
    sport: string;
    seconds: number;
    intensity?: string;
    rating?: string;
    satisfaction?: Satisfaction;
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
        scores: entries?.scores.get(date),
        nextScores: row.inRange ? entries?.scores.get(next) : undefined,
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
                  : (w.estimated ? "Est. " : "") + averageZoneLabel(level),
              rating: w.rating?.difficulty,
              satisfaction: w.rating?.satisfaction,
              note: w.note,
            };
          }),
      };
    })
    .sort((a, b) => b.date - a.date);
}

export type ExplorerMetric = "Next HRV" | "Next energy" | "Feedback";

export function explorerMetrics(
  days: readonly ExplorerDay[],
  workoutsReady: boolean,
) {
  const metrics: ExplorerMetric[] = [];
  if (days.some((d) => d.nextHrv != null)) metrics.push("Next HRV");
  if (days.some((d) => d.nextScores)) metrics.push("Next energy");
  if (
    workoutsReady &&
    days.some((d) => d.workouts.some((w) => w.rating || w.satisfaction))
  )
    metrics.push("Feedback");
  return metrics;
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
