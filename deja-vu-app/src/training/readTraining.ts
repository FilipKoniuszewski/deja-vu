import { shiftDay } from "../health/dayNavigation";
import type { trainingIndex } from "../health/workouts";
import { eligibleMorning, localDay } from "../checkin/morning";
import { readMorning, readFeedback } from "../checkin/store";
import {
  basis,
  positive,
  rankWorkouts,
  workoutCandidates,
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
      return {
        hrv: night && !night.partial && positive(night.hrv) ? night.hrv : null,
        energy: eligibleMorning(entry, date, end) ? entry.scores.energy : null,
      };
    }),
  );
}

export async function workoutContext(
  w: Measured,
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
    feedback:
      feedback?.status === "saved" && Date.parse(feedback.updatedAt) < cutoff
        ? feedback
        : null,
  };
}

type Morning = Awaited<ReturnType<typeof mornings>>[number];
export function weekChange(values: Morning[], metric: keyof Morning) {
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
    energy: weekChange(values, "energy"),
  };
}
