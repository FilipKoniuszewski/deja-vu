import { shiftDay } from "../health/dayNavigation";
import { loadBefore } from "../health/recentLoad";
import type { trainingIndex, readLoadRecords } from "../health/workouts";
import { eligibleMorning, localDay } from "../checkin/morning";
import { readMorning, readFeedback } from "../checkin/store";
import { historicalFeedback } from "../recall/trainingSummary";
import {
  basis,
  positive,
  rankWorkouts,
  workoutCandidates,
  type MatchedWorkout,
  type Measured,
  type Workout,
  type Week,
} from "./match";

export type Index = Awaited<ReturnType<typeof trainingIndex>>;

export async function matchingWorkouts(
  target: Measured,
  today: Workout[],
  index: Index,
  signal: AbortSignal,
) {
  const candidates = workoutCandidates(target, today, index.records);
  const power = new Map<string, number | null>();
  if (basis(target) === "power") {
    for (let i = 0; i < candidates.length; i += 4) {
      if (signal.aborted) throw Error("Cancelled");
      await Promise.all(
        candidates.slice(i, i + 4).map(async ({ workout: { id } }) => {
          power.set(id, await index.power(id));
        }),
      );
    }
  }
  if (signal.aborted) throw Error("Cancelled");
  return Promise.all(
    rankWorkouts(target, candidates, power).map(async (w) => ({
      ...w,
      averageHR: await index.averageHR(w.id),
      watts: w.cycling ? (power.get(w.id) ?? (await index.power(w.id))) : null,
    })),
  );
}

// Read context only after opening a comparison. The workout date anchors
// the overnight HRV before it. Pair it with the following local morning.
async function mornings(start: number, count: number, signal: AbortSignal) {
  const end = shiftDay(start, count);
  const { readTrendHistory } = await import("../health/readHealth");
  const nights = await readTrendHistory(end, count).catch(() => []);
  return Promise.all(
    Array.from({ length: count }, async (_, i) => {
      if (signal.aborted) throw Error("Cancelled");
      const date = shiftDay(start, i);
      const night = nights.find((n) => n.date === date);
      const entry = await readMorning(localDay(new Date(date))).catch(
        () => null,
      );
      const scores = eligibleMorning(entry, date, end) ? entry.scores : null;
      return {
        hrv: night && !night.partial && positive(night.hrv) ? night.hrv : null,
        resting: night && positive(night.resting) ? night.resting : null,
        scores,
        energy: scores?.energy ?? null,
      };
    }),
  );
}

export async function workoutContext(
  w: MatchedWorkout,
  cutoff: number,
  signal: AbortSignal,
) {
  const start = shiftDay(w.start, 0);
  const [values, feedback] = await Promise.all([
    mornings(start, shiftDay(start, 2) <= cutoff ? 2 : 1, signal),
    readFeedback(w.id).catch(() => null),
  ]);
  return {
    before: values[0],
    after: values[1],
    feedback: historicalFeedback(feedback, w.end, cutoff),
  };
}

type Morning = Awaited<ReturnType<typeof mornings>>[number];
export function weekChange(
  values: Morning[],
  metric: "hrv" | "resting" | "energy",
) {
  let total = 0,
    pairs = 0;
  for (let i = 0; i < 7; i++) {
    const a = values[i]?.[metric],
      b = values[i + 7]?.[metric];
    if (positive(a) && positive(b)) {
      pairs++;
      total += b - a;
    }
  }
  return { pairs, delta: pairs >= 3 ? total / pairs : null };
}

export async function weekContext(week: Week, signal: AbortSignal) {
  const values = await mornings(week.start, 14, signal);
  return {
    hrv: weekChange(values, "hrv"),
    resting: weekChange(values, "resting"),
    energy: weekChange(values, "energy"),
  };
}

// Summarize the observed time only. Never extrapolate missing HR samples.
export function weekProfile(
  records: {
    activity: string;
    points: number | null;
    zones?: number[];
    estimated?: boolean;
  }[],
  includeSportTotals = true,
) {
  const sports = new Map<string, number>();
  let total = 0,
    high = 0;
  for (const w of records) {
    if (
      !positive(w.points) ||
      w.zones?.length !== 5 ||
      w.zones.some((v) => !Number.isFinite(v) || v < 0)
    )
      return "";
    const time = w.zones.reduce((sum, v) => sum + v, 0);
    if (!time) return "";
    total += time;
    high += w.zones[3] + w.zones[4];
    sports.set(w.activity, (sports.get(w.activity) ?? 0) + w.points);
  }
  if (!total) return "";
  const split =
    includeSportTotals && sports.size > 1
      ? [...sports]
          .sort((a, b) => b[1] - a[1])
          .map(([sport, n]) => sport + " " + Math.round(n) + " pts")
      : [];
  return (
    [
      ...split,
      "Z4–5 · " + Math.round((high / total) * 100) + "% of recorded HR time",
    ].join(" · ") + (records.some((w) => w.estimated) ? " (estimated)" : "")
  );
}
// Do not label a subset as the load for the whole week.
export function weeklyLoadText(
  end: number,
  records: Awaited<ReturnType<typeof readLoadRecords>>,
  expected: number,
) {
  if (!expected || records.length !== expected) return null;
  const { week } = loadBefore(end, records);
  if (week.sessions !== expected) return null;
  const scored = records.filter((w) => w.end <= end && positive(w.points));
  const summary =
    week.complete && week.points !== null
      ? Math.round(week.points) +
        " pts" +
        (week.estimated ? " (estimated)" : "")
      : week.measured + " of " + expected + " scored";
  const profile = weekProfile(scored, week.complete);
  return summary + (profile ? "\n" + profile : "");
}

export function longestRun(week: Week) {
  let current = 0,
    best = 0;
  for (const d of week.days) {
    current = d.sessions.length ? current + 1 : 0;
    best = Math.max(best, current);
  }
  return best;
}
