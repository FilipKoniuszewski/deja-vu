import { dailyTotals, loadWindow, classifyDailyLoads } from "./dailyLoad";
import { readLoadRecords } from "../health/workouts";
import { shiftDay } from "../health/dayNavigation";
import { readFeedback } from "../checkin/store";
import { savedRating, type SessionOutcome } from "./trainingSummary";

export async function readTrainingOutcomes(
  matches: readonly { date: number }[],
  signal: AbortSignal,
) {
  const dates = new Set(matches.map((m) => m.date));
  if (!dates.size) return [];
  const workouts = await readLoadRecords(
    Math.min(...dates),
    shiftDay(Math.max(...dates), 1),
    signal,
    dates,
  );
  const sessions: SessionOutcome[] = [];
  for (const {
    id,
    start,
    end,
    points,
    mean,
    activity,
    issue,
    coverage,
    estimated,
  } of workouts) {
    if (signal.aborted) break;
    const feedback = await readFeedback(id).catch(() => null);
    sessions.push({
      id,
      start,
      end,
      points,
      mean,
      rating: savedRating(feedback),
      note: feedback?.status === "saved" ? feedback.note : undefined,
      activity,
      issue,
      coverage,
      estimated,
    });
  }
  return sessions;
}

// Reuse matched workouts, including those in another match's baseline.
export async function readDailyLoads(
  matches: readonly { date: number }[],
  sessions: readonly SessionOutcome[],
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
  return classifyDailyLoads(dates, [...sessions, ...prior]);
}
