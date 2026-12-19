import {
  eligibleMorning,
  localDay,
  type Scores,
  type Entry,
} from "../checkin/morning";
import type { Feedback } from "../checkin/workout";
import { shiftDay } from "../health/dayNavigation";
import type { WorkoutSummaries } from "../health/workouts";
import { savedRating } from "./trainingSummary";
import type { Morning } from "./compare";

type Source = { date: number; note: string; scores: Scores };
type Reads = {
  health: (
    date: number,
  ) => Promise<{ night?: Morning; resting?: number | null }>;
  workouts: (date: number) => Promise<WorkoutSummaries>;
  feedback: (id: string) => Promise<Feedback | null>;
  morning: (day: string) => Promise<Entry | null>;
};
export async function experience(
  source: Source,
  reference: number,
  reads: Reads,
  signal: AbortSignal,
) {
  const { date, note, scores } = source;
  const next = shiftDay(date, 1);
  if (signal.aborted || next > reference) return;
  const [health, days, after] = await Promise.all([
    reads.health(date).catch(() => undefined),
    reads.workouts(date).catch(() => undefined),
    next < reference
      ? reads.morning(localDay(new Date(next))).catch(() => null)
      : null,
  ]);
  if (signal.aborted) return;
  const night = health?.night;
  const complete = night?.date === date && !night.partial;
  const sessions =
    days?.get(date)?.filter((w) => w.start >= date && w.start < next) ?? [];
  const workouts = await Promise.all(
    sessions.slice(0, 8).map(async (w) => {
      const f = await reads.feedback(w.id).catch(() => null);
      const rating =
        f?.status === "saved" && Date.parse(f.updatedAt) < reference
          ? savedRating(f)
          : null;
      return { activity: w.activity, ...rating };
    }),
  );
  if (signal.aborted) return;
  return {
    note,
    scores,
    sleepMinutes: complete ? night.minutes : null,
    hrvMs: complete && night.count > 0 ? night.hrv : null,
    restingBpm: health?.resting ?? null,
    workouts,
    recordedSessions: days ? sessions.length : null,
    ...(next < reference && eligibleMorning(after, next, reference)
      ? { nextScores: after.scores }
      : {}),
  };
}
export type Experience = NonNullable<Awaited<ReturnType<typeof experience>>>;
