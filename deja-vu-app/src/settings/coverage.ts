import { completeExperience, inComparisonGroup } from "../checkin/experience";
import {
  eligibleMorning,
  fields,
  localDay,
  type Entry,
  type Scores,
} from "../checkin/morning";
import type { Feedback } from "../checkin/workout";
import { shiftDay } from "../health/dayNavigation";
import type { WorkoutSummaries } from "../health/workouts";
import { historyDays } from "../recall/compare";
import {
  minimumRatedDays,
  minimumRatedSessions,
  savedRating,
} from "../recall/trainingSummary";

type Reads = {
  morning: (key: string) => Promise<Entry | null>;
  workouts: (
    start: number,
    end: number,
    signal: AbortSignal,
  ) => Promise<WorkoutSummaries>;
  feedback: (id: string) => Promise<Feedback | null>;
};

type Pair = { date: number; scores: Scores };

// Flag exact matches only. Three IDs in one time slot are one suspect group.
function possibleDuplicateGroups(workouts: WorkoutSummaries) {
  let groups = 0;
  for (const day of workouts.values()) {
    const slots = new Map<string, Set<string>>();
    for (const { id, activity, start, end } of day) {
      if (!activity || activity === "Other" || activity === "Other workout")
        continue;
      if (!(end > start)) continue;
      const key = `${activity}:${start}:${end}`;
      const ids = slots.get(key) ?? new Set<string>();
      ids.add(id);
      slots.set(key, ids);
    }
    for (const ids of slots.values()) if (ids.size > 1) groups++;
  }
  return groups;
}

function count(rows: Pair[]) {
  const days = new Set(rows.map((row) => row.date)).size;
  return {
    sessions: rows.length,
    days,
    enough: rows.length >= minimumRatedSessions && days >= minimumRatedDays,
  };
}

// Screen for sample size only. Neither rating value affects the split.
function comparisons(rows: Pair[]) {
  return fields.map(([key, label]) => {
    const target = rows.filter(({ scores }) => inComparisonGroup(scores, key));
    const other = rows.filter(({ scores }) => !inComparisonGroup(scores, key));
    return {
      label: label + (key === "soreness" ? " 4–5" : " 1–2"),
      target: count(target),
      other: count(other),
    };
  });
}

async function batches<T>(
  items: T[],
  signal: AbortSignal,
  read: (item: T) => Promise<void>,
) {
  for (let i = 0; i < items.length; i += 8) {
    if (signal.aborted) throw new Error("Coverage cancelled");
    await Promise.all(items.slice(i, i + 8).map(read));
  }
}

export async function readCoverage(
  now: number,
  signal: AbortSignal,
  reads: Reads,
) {
  const end = shiftDay(now, 0);
  const start = shiftDay(end, -historyDays);
  const mornings = new Map<number, Entry>();
  let notes = 0;
  let eligible = 0;
  const dates = Array.from({ length: historyDays }, (_, i) =>
    shiftDay(start, i),
  );
  await batches(dates, signal, async (date) => {
    const entry = await reads.morning(localDay(new Date(date)));
    if (entry?.status !== "saved") return;
    mornings.set(date, entry);
    if (entry.note.trim()) notes++;
    if (eligibleMorning(entry, date, end)) eligible++;
  });
  const summary = {
    start,
    last: dates[dates.length - 1],
    saved: mornings.size,
    notes,
    eligible,
  };
  if (signal.aborted) throw new Error("Coverage cancelled");
  const workouts = await reads.workouts(start, end, signal).catch(() => null);
  if (!workouts) return { ...summary, training: null };

  const sports = new Map<
    string,
    { total: number; rated: number; pairs: Pair[] }
  >();
  const pairs: Pair[] = [];
  let total = 0;
  let rated = 0;
  await batches([...workouts.values()].flat(), signal, async (workout) => {
    const { activity, id, start: time } = workout;
    const sport = sports.get(activity) ?? { total: 0, rated: 0, pairs: [] };
    sports.set(activity, sport);
    sport.total++;
    total++;
    const feedback = await reads.feedback(id);
    if (feedback?.status !== "saved" || !savedRating(feedback)) return;
    sport.rated++;
    rated++;
    const date = shiftDay(time, 0);
    const entry = mornings.get(date) ?? null;
    const scores = completeExperience(entry, date, workout, feedback, end - 1);
    if (!scores) return;
    const pair = { date, scores };
    sport.pairs.push(pair);
    pairs.push(pair);
  });
  const activities = [...sports]
    .map(([activity, sport]) => ({
      activity,
      total: sport.total,
      rated: sport.rated,
      paired: count(sport.pairs),
      comparisons: comparisons(sport.pairs),
    }))
    .sort(
      (a, b) =>
        b.paired.sessions - a.paired.sessions ||
        b.total - a.total ||
        a.activity.localeCompare(b.activity),
    );
  return {
    ...summary,
    training: {
      total,
      rated,
      paired: count(pairs),
      activities,
      possibleDuplicateGroups: possibleDuplicateGroups(workouts),
    },
  };
}
