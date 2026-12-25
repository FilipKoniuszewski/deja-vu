import { shiftDay } from "../health/dayNavigation";
import { baselineDays } from "../health/baseline";
import { compareMornings, historyDays, type Morning } from "../recall/compare";
import { withRecordedTraining } from "../recall/recordedTraining";
import type { WorkoutSummaries } from "../health/workouts";
import type { Index } from "../training/readTraining";

const days = 30;
// Reconstruct the no-note path only. Never read or save reports, ratings or notes.
export async function replay(
  end: number,
  mornings: Morning[],
  index: Index,
  signal: AbortSignal,
) {
  const summary = {
    eligible: 0,
    matched: 0,
    observations: 0,
    measured: 0,
    repeats: 0,
    recurring: 0,
    heartSpread: 0,
  };
  const lastTopic = new Map<string, number>();
  const recent: { date: number; text: string }[] = [];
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
    const checks = new Set<string>();
    const draft = await withRecordedTraining(
      { day, result, entry: { summaries } },
      { text: "Today" },
      false,
      recent.filter((r) => r.date >= shiftDay(date, -5)).map((r) => r.text),
      undefined,
      index,
      signal,
      (code) => checks.add(code),
    );
    if (signal.aborted) throw Error("Cancelled");
    if (checks.has("recent") || checks.has("repeat")) summary.repeats++;
    if (checks.has("measured")) summary.measured++;
    if (draft.sources?.Training?.length) {
      summary.observations++;
      // A repeated topic is not necessarily a repeated finding. Measure
      // recurrence separately from rejected duplicates.
      const sport = ["cycling", "running", "swimming", "strength"].find((k) =>
        checks.has(k),
      );
      if (checks.has("heartSpread")) summary.heartSpread++;
      const kind = checks.has("heartSpread")
        ? "heart"
        : checks.has("measured")
          ? checks.has("spread")
            ? "spread"
            : "output"
          : "duration";
      if (sport) {
        const key = sport + "/" + kind;
        if ((lastTopic.get(key) ?? -Infinity) >= shiftDay(date, -5))
          summary.recurring++;
        lastTopic.set(key, date);
      }
      recent.push({ date, text: draft.text });
    }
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
  return replay(end, mornings, index, signal);
}
