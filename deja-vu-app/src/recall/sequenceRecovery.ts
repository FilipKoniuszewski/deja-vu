import { shiftDay } from "../health/dayNavigation";
import { localDay } from "../checkin/morning";
import type { WorkoutSummaries } from "../health/workouts";
import { historyDays } from "./compare";
import type { Year } from "./yearHistory";
import type { Observation } from "./patterns";

// Pick the exposure from yesterday and the preceding day. Require disjoint
// date windows, exact adjacent check-ins and no workout before either score.
export function sequenceRecovery(
  reference: number,
  summaries: WorkoutSummaries,
  mornings: Year["mornings"],
): Observation | undefined {
  if (!mornings?.size) return;
  const first = shiftDay(reference, -historyDays);
  const starts = new Map<number, number>();
  const invalid = new Set<number>();
  for (const [date, workouts] of summaries) {
    if (date < first || date >= reference) continue;
    for (const w of workouts) {
      if (
        !(
          w.start >= date &&
          w.start < shiftDay(date, 1) &&
          w.start < w.end &&
          w.end <= shiftDay(date, 1)
        )
      ) {
        invalid.add(date);
        invalid.add(shiftDay(date, 1));
        continue;
      }
      starts.set(date, Math.min(w.start, starts.get(date) ?? Infinity));
    }
  }
  const yesterday = shiftDay(reference, -1),
    prior = shiftDay(reference, -2);
  if (
    !starts.has(yesterday) ||
    !starts.has(prior) ||
    invalid.has(yesterday) ||
    invalid.has(prior)
  )
    return;
  const consecutive: string[] = [],
    other: string[] = [];
  let less = 0,
    base = 0;
  for (let i = 2; i < historyDays; i++) {
    const date = shiftDay(reference, -i),
      before = shiftDay(date, -1),
      after = shiftDay(date, 1);
    if (!starts.has(date) || [before, date, after].some((d) => invalid.has(d)))
      continue;
    const a = mornings.get(date),
      b = mornings.get(after);
    if (
      !a ||
      !b ||
      a.at >= starts.get(date)! ||
      b.at >= (starts.get(after) ?? Infinity)
    )
      continue;
    const lower = b.scores.energy < a.scores.energy;
    if (starts.has(before)) {
      consecutive.push(localDay(new Date(date)));
      if (lower) less++;
    } else {
      other.push(localDay(new Date(date)));
      if (lower) base++;
    }
    i += 2;
  }
  if (
    consecutive.length < 3 ||
    other.length < 3 ||
    less * other.length === base * consecutive.length
  )
    return;
  const change = (down: number, n: number) =>
    down
      ? `fell in ${down} of ${n} comparisons`
      : `held steady or rose in all ${n} comparisons`;
  return {
    body: `After consecutive workout days, your next-morning energy rating ${change(less, consecutive.length)}. After a workout day with no workout logged the day before, it ${change(base, other.length)}.`,
    sources: [
      { metric: "consecutive", days: consecutive.sort() },
      { metric: "isolated", days: other.sort() },
    ],
  };
}
