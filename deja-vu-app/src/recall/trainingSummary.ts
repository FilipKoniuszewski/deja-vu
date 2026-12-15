import type { MissingIntensity } from "../health/workouts";
import type { Outcomes } from "./outcomes";
import type { Feedback } from "../checkin/workout";
import { shiftDay } from "../health/dayNavigation";

export type SessionOutcome = {
  id: string;
  activity: string;
  issue?: MissingIntensity;
  coverage?: number;
  start: number;
  end: number;
  mean?: number;
  estimated?: boolean;
  rating: Pick<
    Extract<Feedback, { version: 2 }>,
    "satisfaction" | "difficulty"
  > | null;
};
const bands = [
  "Easy",
  "Moderate",
  "Hard",
  "Unclassified",
  "Mixed",
  "No workouts found",
] as const;
type Band = (typeof bands)[number];
function band(mean?: number): Band {
  if (mean == null || !Number.isFinite(mean) || mean < 1 || mean > 5)
    return "Unclassified";
  return Math.round(mean) <= 2
    ? "Easy"
    : Math.round(mean) === 3
      ? "Moderate"
      : "Hard";
}
export function trainingSummary(
  report: Outcomes,
  sessions: readonly SessionOutcome[],
) {
  const groups = new Map(
    bands.map((name) => [
      name,
      {
        name,
        sessions: 0,
        estimated: 0,
        rated: 0,
        satisfied: 0,
        harder: 0,
        days: 0,
        paired: 0,
        change: 0,
      },
    ]),
  );
  const unique = [...new Map(sessions.map((s) => [s.id, s])).values()];
  for (const row of report.rows) {
    const next = shiftDay(row.date, 1);
    const todays = unique.filter((s) => s.start >= row.date && s.start < next);
    const categories = new Set<Band>();
    for (const session of todays) {
      const key = band(session.mean);
      const group = groups.get(key)!;
      group.sessions++;
      if (session.estimated) group.estimated++;
      if (session.rating) {
        group.rated++;
        if (session.rating.satisfaction === "Satisfied") group.satisfied++;
        if (session.rating.difficulty === "Harder than expected")
          group.harder++;
      }
      categories.add(session.end > next ? "Unclassified" : key);
    }
    // Ratings belong to sessions. A follow-up belongs to just one calendar day.
    const dayBand: Band = !todays.length
      ? "No workouts found"
      : categories.has("Unclassified")
        ? "Unclassified"
        : categories.size > 1
          ? "Mixed"
          : band(todays[0].mean);
    const day = groups.get(dayBand)!;
    day.days++;
    if (row.hrv) {
      day.paired++;
      day.change += row.hrv.change;
    }
  }
  return [...groups.values()]
    .filter((g) => g.sessions || g.days)
    .map((g) => ({ ...g, mean: g.paired ? g.change / g.paired : null }));
}

export function missingByReason(sessions: readonly SessionOutcome[]) {
  const groups = new Map<MissingIntensity, SessionOutcome[]>();
  for (const session of sessions) {
    if (!session.issue) continue;
    const entries = groups.get(session.issue) ?? [];
    entries.push(session);
    groups.set(session.issue, entries);
  }
  return [...groups].sort((a, b) => b[1].length - a[1].length);
}
