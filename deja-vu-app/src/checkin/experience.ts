import { eligibleMorning, fields, type Entry, type Scores } from "./morning";
import type { Feedback } from "./workout";

export function inComparisonGroup(scores: Scores, key: keyof Scores) {
  return key === "soreness" ? scores[key] >= 4 : scores[key] <= 2;
}

export function sharedConcerns(today: Scores, earlier: Scores) {
  return fields.filter(
    ([key]) => inComparisonGroup(today, key) && inComparisonGroup(earlier, key),
  ).length;
}

// A day alone does not establish that the check-in preceded this session.
export function completeExperience(
  entry: Entry | null,
  date: number,
  workout: { start: number; end: number },
  feedback: Feedback | null,
  cutoff: number,
) {
  if (
    !eligibleMorning(entry, date, workout.start - 1) ||
    feedback?.status !== "saved" ||
    !("version" in feedback) ||
    feedback.version !== 2
  )
    return;
  const recorded = Date.parse(feedback.recordedAt);
  const edited = Date.parse(feedback.updatedAt);
  if (
    workout.start < workout.end &&
    workout.end <= recorded &&
    recorded <= edited &&
    edited <= cutoff
  )
    return entry.scores;
}
