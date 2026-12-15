import { readLoadRecords } from "../health/workouts";
import { shiftDay } from "../health/dayNavigation";
import { readFeedback } from "../checkin/store";
import type { SessionOutcome } from "./trainingSummary";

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
    mean,
    activity,
    issue,
    coverage,
    estimated,
  } of workouts) {
    if (signal.aborted) break;
    const feedback = await readFeedback(id).catch(() => null);
    const rating =
      feedback?.status === "saved" &&
      "version" in feedback &&
      feedback.version === 2
        ? {
            satisfaction: feedback.satisfaction,
            difficulty: feedback.difficulty,
          }
        : null;
    sessions.push({
      id,
      start,
      end,
      mean,
      rating,
      activity,
      issue,
      coverage,
      estimated,
    });
  }
  return sessions;
}
