import type { LoadBand } from "./dailyLoad";
import type { MissingIntensity } from "../health/workouts";
import type { Horizon, Outcomes } from "./outcomes";
import type { Feedback } from "../checkin/workout";
import { shiftDay } from "../health/dayNavigation";

export type SessionOutcome = {
  id: string;
  activity: string;
  points: number | null;
  issue?: MissingIntensity;
  coverage?: number;
  start: number;
  end: number;
  seconds?: number;
  mean?: number;
  estimated?: boolean;
  note?: string;
  rating: Pick<
    Extract<Feedback, { version: 2 }>,
    "satisfaction" | "difficulty"
  > | null;
};
type RatedWorkout = Pick<SessionOutcome, "id" | "start" | "activity"> & {
  date: number;
  estimated: boolean;
  rating: NonNullable<SessionOutcome["rating"]>;
};

// Historical reports and Explore must see the same version of a workout.
export function historicalFeedback(
  feedback: Feedback | null,
  end: number,
  reference: number,
) {
  if (feedback?.status !== "saved") return null;
  const recorded = Date.parse(feedback.recordedAt);
  const edited = Date.parse(feedback.updatedAt);
  return end <= recorded && recorded <= edited && edited < reference
    ? feedback
    : null;
}

export function savedRating(
  feedback: Feedback | null,
): SessionOutcome["rating"] {
  if (
    feedback?.status !== "saved" ||
    !("version" in feedback) ||
    feedback.version !== 2
  )
    return null;
  return {
    satisfaction: feedback.satisfaction,
    difficulty: feedback.difficulty,
  };
}

const bands = [
  "Easy",
  "Moderate",
  "Hard",
  "Unclassified",
  "Mixed",
  "No workouts found",
] as const;
type Band = (typeof bands)[number];
export function averageZoneLabel(name: string) {
  switch (name) {
    case "Easy":
      return "low average HR zone";
    case "Moderate":
      return "moderate average HR zone";
    case "Hard":
      return "high average HR zone";
    default:
      return name;
  }
}

export function band(mean?: number): Band {
  if (mean == null || !Number.isFinite(mean) || mean < 1 || mean > 5)
    return "Unclassified";
  return Math.round(mean) <= 2
    ? "Easy"
    : Math.round(mean) === 3
      ? "Moderate"
      : "Hard";
}
function ratingSummary(evidence: RatedWorkout[]) {
  const satisfaction = { Satisfied: 0, Neutral: 0, Disappointed: 0 };
  const difficulty = {
    "Easier than expected": 0,
    "As expected": 0,
    "Harder than expected": 0,
  };
  let harderAndSatisfied = 0;
  for (const { rating } of evidence) {
    satisfaction[rating.satisfaction]++;
    difficulty[rating.difficulty]++;
    if (
      rating.satisfaction === "Satisfied" &&
      rating.difficulty === "Harder than expected"
    )
      harderAndSatisfied++;
  }
  return {
    rated: evidence.length,
    ratedDays: new Set(evidence.map((session) => session.date)).size,
    satisfaction,
    difficulty,
    satisfied: satisfaction.Satisfied,
    harder: difficulty["Harder than expected"],
    harderAndSatisfied,
  };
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
        evidence: [] as RatedWorkout[],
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
        group.evidence.push({
          date: row.date,
          id: session.id,
          activity: session.activity,
          start: session.start,
          estimated: !!session.estimated,
          rating: {
            satisfaction: session.rating.satisfaction,
            difficulty: session.rating.difficulty,
          },
        });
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
    .map((g) => ({
      ...g,
      ...ratingSummary(g.evidence),
      mean: g.paired ? g.change / g.paired : null,
    }));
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

export const minimumRatedSessions = 3;
export const minimumRatedDays = 2;

// Select by available evidence before looking at satisfaction or difficulty.
function strongestIntensity<
  T extends { name: Band; rated: number; ratedDays: number },
>(groups: T[]): T | undefined {
  return groups
    .filter(
      (g) =>
        (g.name === "Easy" || g.name === "Moderate" || g.name === "Hard") &&
        g.rated >= minimumRatedSessions &&
        g.ratedDays >= minimumRatedDays,
    )
    .sort((a, b) => b.rated - a.rated || b.ratedDays - a.ratedDays)[0];
}

export function sportIntensity(
  groups: { name: Band; evidence: RatedWorkout[] }[],
  sport: string,
) {
  return strongestIntensity(
    groups.map(({ name, evidence }) => {
      const sessions = evidence.filter((session) => session.activity === sport);
      return { name, sessions, ...ratingSummary(sessions) };
    }),
  );
}

export function workoutObservation(
  groups: ReturnType<typeof trainingSummary>,
  scope: "all" | "ratedOnly" = "all",
) {
  const best = strongestIntensity(groups);
  if (!best) return null;
  const { name, rated, harder, satisfied, evidence } = best;
  const workouts = rated + " rated workouts with a " + averageZoneLabel(name);
  const metric = harder > rated / 2 ? "harder" : "satisfied";
  return {
    name,
    metric,
    count: best[metric],
    total: rated,
    ratedDays: best.ratedDays,
    // Daily does not classify sessions without feedback.
    classifiedSessions: scope === "all" ? best.sessions : null,
    withoutRating: scope === "all" ? best.sessions - rated : null,
    ratedWithEstimatedIntensity: evidence.filter((session) => session.estimated)
      .length,
    satisfaction: best.satisfaction,
    difficulty: best.difficulty,
    harderAndSatisfied: best.harderAndSatisfied,
    sessions: evidence,
    text:
      (metric === "harder"
        ? harder + " of the " + workouts + " felt harder than expected."
        : "You felt satisfied after " +
          satisfied +
          " of the " +
          workouts +
          ".") +
      (evidence.some((s) => s.estimated)
        ? " Some HR zones were estimated."
        : ""),
  } as const;
}

export const minimumPairedDays = 3;
const countBands = ["No workouts found", "1 workout", "2+ workouts"] as const;

export function workoutCountBand(count: number) {
  return countBands[Math.min(2, count)];
}

export function workoutCountsByDate(sessions: readonly SessionOutcome[]) {
  const dates = new Map<number, Set<string>>();
  for (const session of sessions) {
    const date = new Date(session.start).setHours(0, 0, 0, 0);
    const ids = dates.get(date) ?? new Set<string>();
    ids.add(session.id);
    dates.set(date, ids);
  }
  return (date: number) => workoutCountBand(dates.get(date)?.size ?? 0);
}

export function workoutCountSummary(
  report: Outcomes,
  sessions: readonly SessionOutcome[],
) {
  const countBand = workoutCountsByDate(sessions);
  const groups = countBands.map((name) => ({
    name,
    days: 0,
    paired: 0,
    change: 0,
  }));
  for (const row of report.rows) {
    const group = groups.find((g) => g.name === countBand(row.date))!;
    group.days++;
    if (row.hrv) {
      group.paired++;
      group.change += row.hrv.change;
    }
  }
  return groups
    .filter((g) => g.days > 0)
    .map((g) => ({ ...g, mean: g.paired ? g.change / g.paired : null }));
}

type ComparisonGroup = {
  name: Band | LoadBand | (typeof countBands)[number];
  paired: number;
  mean: number | null;
};

// Keep the display order stable across horizons, independent of the HRV change.
export function trainingHrvComparison<Name extends ComparisonGroup["name"]>(
  groups: readonly (ComparisonGroup & { name: Name })[],
  horizon: Horizon,
) {
  const signed = (n: number) => (n > 0 ? "+" : "") + n + " ms";
  const rows = groups.flatMap(({ name, paired, mean }) => {
    if (
      name === "Mixed" ||
      name === "Unclassified" ||
      paired < minimumPairedDays ||
      mean === null
    )
      return [];
    const delta = Number(mean.toFixed(1));
    const label =
      name === "No workouts found"
        ? "No workout recorded"
        : averageZoneLabel(name);
    const days =
      name === "No workouts found"
        ? "days with no recorded workout"
        : name === "1 workout"
          ? "days with one recorded workout"
          : name === "2+ workouts"
            ? "days with multiple recorded workouts"
            : name.endsWith(" load")
              ? "days with " + name.toLowerCase()
              : "days with a " + averageZoneLabel(name);
    const value = signed(delta);
    return [{ name, label, days, paired, delta, value }];
  });
  if (!rows.length) return null;
  const when = horizon === 1 ? "the next morning" : horizon + " days later";
  const first = rows[0];
  if (rows.length === 1) {
    const { delta, paired, days } = first;
    const change =
      delta === 0
        ? "unchanged"
        : Math.abs(delta) + " ms " + (delta > 0 ? "higher" : "lower");
    return {
      text: `Across ${paired} ${days}, HRV was ${change} on average ${when}.`,
      bars: [],
    };
  }
  const deltas = rows.map((r) => r.delta);
  const low = Math.min(...deltas),
    high = Math.max(...deltas);
  const scale = Math.max(Math.abs(low), Math.abs(high));
  const bars = rows.map((r) => ({
    ...r,
    extent: scale ? (50 * Math.abs(r.delta)) / scale : 0,
  }));
  const total = rows.reduce((sum, r) => sum + r.paired, 0);
  return {
    text: `Average HRV change ${when} · ${total} days`,
    bars,
  };
}
