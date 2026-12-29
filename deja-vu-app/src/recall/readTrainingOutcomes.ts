import { dailyTotals, loadWindow, classifyDailyLoads } from "./dailyLoad";
import { readLoadRecords, type WorkoutSummaries } from "../health/workouts";
import { shiftDay } from "../health/dayNavigation";
import { readFeedback } from "../checkin/store";
import {
  historicalFeedback,
  savedRating,
  type SessionOutcome,
} from "./trainingSummary";

export async function readTrainingOutcomes(
  matches: readonly { date: number }[],
  reference: number,
  signal: AbortSignal,
  feedbackFor = readFeedback,
) {
  const dates = new Set(
    matches.map((m) => m.date).filter((date) => date < reference),
  );
  if (!dates.size) return [];
  const records = await readLoadRecords(
    Math.min(...dates),
    shiftDay(Math.max(...dates), 1),
    signal,
    dates,
  );
  const workouts = records.filter(
    ({ start, end }) => start < end && end <= reference,
  );
  const sessions: SessionOutcome[] = [];
  for (let i = 0; i < workouts.length && !signal.aborted; i += 8) {
    const batch = await Promise.all(
      workouts.slice(i, i + 8).map(async (workout) => {
        const feedback = historicalFeedback(
          await feedbackFor(workout.id).catch(() => null),
          workout.end,
          reference,
        );
        if (!feedback) return { ...workout, rating: null };
        return {
          ...workout,
          rating: savedRating(feedback),
          note: feedback.note,
        };
      }),
    );
    if (!signal.aborted) sessions.push(...batch);
  }
  return sessions;
}

// Reuse matched workouts, including those in another match's baseline.
export async function readDailyLoads(
  matches: readonly { date: number }[],
  sessions: Parameters<typeof dailyTotals>[0],
  signal: AbortSignal,
) {
  const dates = matches.map((m) => m.date);
  const needed = new Set<number>();
  if (signal.aborted) throw new Error("Load comparison cancelled");
  const totals = dailyTotals(sessions);
  for (const date of dates) {
    if (!totals.get(date)) continue;
    for (let i = 1; i <= loadWindow; i++) needed.add(shiftDay(date, -i));
  }
  for (const date of dates) needed.delete(date);
  const prior = needed.size
    ? await readLoadRecords(
        Math.min(...needed),
        shiftDay(Math.max(...needed), 1),
        signal,
        needed,
      )
    : [];
  if (signal.aborted) throw new Error("Load comparison cancelled");
  if (prior.some((s) => s.issue === "heartRead" || s.issue === "settings"))
    throw new Error("Load history unavailable");
  return classifyDailyLoads(dates, [...sessions, ...prior]);
}

// Daily needs all sessions on eligible dates, independently of feedback.
export async function readRecoveryLoads(
  dates: Set<number>,
  signal: AbortSignal,
  summaries: WorkoutSummaries,
  required: number,
) {
  if (signal.aborted || !dates.size) return new Map<number, never>();
  // Keep the count summary retryable when optional HealthKit data is
  // unavailable. Cancellation and conflicting session lists still stop Daily.
  function unavailable(error: unknown) {
    if (signal.aborted) throw error;
    return null;
  }
  const sessions = await readLoadRecords(
    Math.min(...dates),
    shiftDay(Math.max(...dates), 1),
    signal,
    dates,
  ).catch(unavailable);
  if (signal.aborted) throw new Error("Load comparison cancelled");
  if (!sessions) return null;
  // A changed HealthKit snapshot could turn a partial day into a low-load day.
  const expected = new Map(
    [...dates].flatMap((date) =>
      (summaries.get(date) ?? []).map((w) => [w.id, date] as const),
    ),
  );
  if (
    sessions.length !== expected.size ||
    sessions.some((s) => expected.get(s.id) !== shiftDay(s.start, 0))
  )
    throw new Error("Workout history changed");
  if (sessions.some((s) => s.issue === "heartRead" || s.issue === "settings"))
    return null;
  if ([...dailyTotals(sessions).values()].filter(Boolean).length < required)
    return new Map<number, never>();
  return readDailyLoads(
    [...dates].map((date) => ({ date })),
    sessions,
    signal,
  ).catch(unavailable);
}
