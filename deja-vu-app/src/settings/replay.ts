import { localComparison } from "../recall/localComparison";
import type { RatingRead } from "../recall/measuredTraining";
import {
  trainingTopic,
  type Check,
  type RecentReport,
} from "../history/reportChecks";
import { shiftDay } from "../health/dayNavigation";
import { baselineDays } from "../health/baseline";
import { compareMornings, historyDays, type Morning } from "../recall/compare";
import { withRecordedTraining } from "../recall/recordedTraining";
import type { WorkoutSummaries } from "../health/workouts";
import type { Index } from "../training/readTraining";

const days = 30;
// Reconstruct the no-note path only. Use workout ratings only after matching. Never save reports.
export async function replay(
  end: number,
  mornings: Morning[],
  index: Index,
  signal: AbortSignal,
  ratings?: RatingRead,
  limitMs?: number,
) {
  const summary = {
    deadlines: 0,
    failures: 0,
    pairedRatings: 0,
    difficulty: { sparse: 0, tied: 0, conflict: 0, qualified: 0 },
    incompleteRatings: 0,
    eligible: 0,
    matched: 0,
    observations: 0,
    measured: 0,
    repeats: 0,
    recurring: 0,
    heartSpread: 0,
  };
  const recent: (RecentReport & { date: number })[] = [];
  const summaries: WorkoutSummaries = new Map();
  for (const w of index.records) {
    const date = shiftDay(w.start, 0);
    const group = summaries.get(date) ?? [];
    group.push({ ...w, label: w.activity });
    summaries.set(date, group);
  }
  const byDate = new Map(mornings.map((d) => [d.date, d]));
  for (let i = days; i > 0; i--) {
    if (signal.aborted) throw Error("Cancelled");
    const date = shiftDay(end, -i);
    const day = byDate.get(date);
    if (!day) continue;
    const result = compareMornings(
      day,
      mornings.filter((m) => m.date < date),
    );
    if (!result) continue;
    summary.eligible++;
    if (!result.matches.length) continue;
    summary.matched++;
    const checks = new Set<Check["code"]>();
    const history = recent.filter((r) => r.date >= shiftDay(date, -5));
    const comparison = await localComparison(
      signal,
      (child) =>
        withRecordedTraining(
          { day, result, entry: { summaries } },
          { text: "Today" },
          false,
          history,
          undefined,
          index,
          child,
          (code) => checks.add(code),
          ratings,
        ),
      limitMs,
    );
    if (signal.aborted || comparison.status === "cancelled")
      throw Error("Cancelled");
    if (comparison.status !== "completed") {
      if (comparison.status === "deadline") summary.deadlines++;
      else summary.failures++;
      continue;
    }
    // One outcome per morning that reached the rating check, before selection.
    if (checks.has("ratingSparse")) summary.difficulty.sparse++;
    if (checks.has("ratingTied")) summary.difficulty.tied++;
    if (checks.has("ratingConflict")) summary.difficulty.conflict++;
    if (checks.has("ratingQualified")) summary.difficulty.qualified++;
    if (checks.has("ratingRead")) summary.incompleteRatings++;
    if (checks.has("recent") || checks.has("repeat")) summary.repeats++;
    if (checks.has("measured")) summary.measured++;

    const { sources, text } = comparison.value;
    const training = sources?.Training;
    if (!training?.length) continue;
    summary.observations++;
    if (training.some((g) => g.metric === "ratedMatch"))
      summary.pairedRatings++;
    if (checks.has("heartSpread")) summary.heartSpread++;
    // A repeated topic is not necessarily a repeated finding. Measure
    // recurrence separately from rejected duplicates.
    const topic = trainingTopic(checks, training);
    if (topic && history.some((r) => r.topic === topic)) summary.recurring++;
    recent.push({ date, text, topic });
  }
  return summary;
}

export async function readReplay(signal: AbortSignal) {
  const { readEarlierMornings } = await import("../health/readHealth");
  const { trainingIndex } = await import("../health/workouts");
  const end = shiftDay(Date.now(), 0);
  const start = shiftDay(end, -days - historyDays);
  const [mornings, index] = await Promise.all([
    readEarlierMornings(
      end,
      days + historyDays + baselineDays,
      new Date(new Date(end).setHours(12)),
      signal,
    ),
    trainingIndex(start, end, signal),
  ]);
  const { readFeedback } = await import("../checkin/store");
  return replay(end, mornings, index, signal, readFeedback);
}
