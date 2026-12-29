import {
  complete,
  eligibleMorning,
  fields,
  type Entry,
  type Scores,
} from "./morning";
import type { Feedback } from "./workout";

export function inComparisonGroup(scores: Scores, key: keyof Scores) {
  return key === "soreness" ? scores[key] >= 4 : scores[key] <= 2;
}

export function sharedConcerns(today: Scores, earlier: Scores) {
  return fields.filter(
    ([key]) => inComparisonGroup(today, key) && inComparisonGroup(earlier, key),
  ).length;
}

// A close overall match need not be a close account of how someone felt.
// Require comparable answers on every scale, including a shared concern
// when today's check-in reports one.
export function similarCheckIn(today: Scores, earlier?: Scores) {
  if (!earlier || !complete(today) || !complete(earlier)) return false;
  return (
    fields.every(([key]) => Math.abs(today[key] - earlier[key]) <= 1) &&
    (!fields.some(([key]) => inComparisonGroup(today, key)) ||
      sharedConcerns(today, earlier) > 0)
  );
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
