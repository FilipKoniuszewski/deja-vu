import { inComparisonGroup } from "../checkin/experience";
import { fields, type Scores } from "../checkin/morning";
import type { readFeedback } from "../checkin/store";
import { shiftDay } from "../health/dayNavigation";
import { clock, shortActivity, workoutDuration } from "../health/formatWorkout";
import type { WorkoutSummaries } from "../health/workouts";
import type { MorningSearch } from "./search";
import {
  historicalFeedback,
  savedRating,
  type SessionOutcome,
} from "./trainingSummary";
import { memoryDate } from "./reportSections";

type Workout = NonNullable<ReturnType<WorkoutSummaries["get"]>>[number];
type Rating = SessionOutcome["rating"];
export type DailyExperience = {
  date: number;
  outsideGroup: boolean;
  body: string;
};

export function experienceDate({ date, outsideGroup }: DailyExperience) {
  return (
    memoryDate.format(date) + (outsideGroup ? " · Outside the group above" : "")
  );
}

// HealthKit groups by start date. A duplicate or an overnight session can
// affect a morning even when it started outside the matched dates.
export function workoutTiming(summaries: WorkoutSummaries) {
  const overlaps = new Set<string>();
  const latestEnd = new Map<string, Workout>();
  const overnight: Workout[] = [];
  const workouts = [...summaries.values()]
    .flat()
    .filter((w) => w.start < w.end);
  for (const w of workouts.sort((a, b) => a.start - b.start)) {
    if (w.end > shiftDay(w.start, 1)) overnight.push(w);
    if (!w.activity) continue;
    const previous = latestEnd.get(w.activity);
    if (previous && previous.id !== w.id && w.start < previous.end) {
      overlaps.add(previous.id);
      overlaps.add(w.id);
    }
    if (!previous || w.end > previous.end) latestEnd.set(w.activity, w);
  }
  function beforeTraining(date: number, updatedAt: number) {
    return (
      !overnight.some((w) => w.start < date && date < w.end) &&
      !summaries.get(date)?.some((w) => w.start <= updatedAt)
    );
  }
  return { summaries, overlaps, beforeTraining };
}

function sharedRating(today: Scores, earlier: Scores) {
  const [key, label] =
    fields.find(
      ([key]) =>
        inComparisonGroup(today, key) && inComparisonGroup(earlier, key),
    ) ?? fields[0];
  return earlier[key] === today[key]
    ? `${label} was ${earlier[key]}/5 on both mornings.`
    : `${label} was ${earlier[key]}/5 then and ${today[key]}/5 today.`;
}

// One batch at most. Rank by the morning first, then by session start.
// Never order by satisfaction, difficulty, or the next day's answers.
function experienceCandidates(
  reference: number,
  dates: readonly number[],
  mornings: MorningSearch["priorMornings"],
  { summaries, overlaps, beforeTraining }: ReturnType<typeof workoutTiming>,
  known: ReadonlyMap<string, Rating>,
) {
  const candidates = [];
  for (const date of dates) {
    const morning = mornings.get(date);
    const day = summaries.get(date);
    if (
      !morning ||
      !day?.length ||
      date >= reference ||
      !beforeTraining(date, morning.updatedAt)
    )
      continue;
    const next = shiftDay(date, 1);
    for (const w of [...day].sort(
      (a, b) => a.start - b.start || a.id.localeCompare(b.id),
    )) {
      if (
        overlaps.has(w.id) ||
        !w.activity ||
        !(date <= w.start && w.start < w.end && w.end <= next)
      )
        continue;
      const rating = known.get(w.id);
      if (rating === null) continue;
      candidates.push({ date, w, morning, multiple: day.length > 1, rating });
      if (rating || candidates.length === 8) return candidates;
    }
  }
  return candidates;
}

export async function dailyExperience(
  reference: number,
  result: NonNullable<MorningSearch["result"]>,
  search: MorningSearch,
  timing: ReturnType<typeof workoutTiming>,
  known: ReadonlyMap<string, Rating>,
  read: typeof readFeedback,
) {
  const today = search.scoresToday;
  if (!today || !result.checkInDates?.length || search.incompleteRanking)
    return;
  const candidates = experienceCandidates(
    reference,
    result.checkInDates,
    search.priorMornings,
    timing,
    known,
  );
  const ratings = await Promise.all(
    candidates.map(
      async ({ w, rating }) =>
        rating ??
        savedRating(historicalFeedback(await read(w.id), w.end, reference)),
    ),
  );
  const i = ratings.findIndex(Boolean);
  if (i < 0) return;
  const { date, w, morning, multiple } = candidates[i];
  const rating = ratings[i]!;
  const next = shiftDay(date, 1);
  const after = next < reference ? search.priorMornings.get(next) : undefined;
  const nextEnergy =
    after && after.at >= w.end && timing.beforeTraining(next, after.updatedAt)
      ? `Next morning · Energy ${after.scores.energy}/5`
      : undefined;
  const session = [
    multiple && clock.format(w.start),
    shortActivity(w.activity),
    w.seconds && w.seconds > 0 ? workoutDuration(w.seconds) : undefined,
  ]
    .filter(Boolean)
    .join(" · ");
  const body = [
    sharedRating(today, morning.scores),
    session,
    rating.difficulty + " · " + rating.satisfaction,
    nextEnergy,
  ]
    .filter(Boolean)
    .join("\n");
  return {
    date,
    outsideGroup: !result.matches.some((m) => m.date === date),
    body,
  };
}
