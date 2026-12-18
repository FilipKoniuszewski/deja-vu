import { hrvObservation, type HrvObservation } from "./hrvObservation";
import type { Outcomes } from "./outcomes";

export function matchedWorkoutCounts(
  matches: readonly { date: number }[],
  workouts: ReadonlyMap<number, readonly unknown[]>,
) {
  const counts = matches.map(({ date }) => workouts.get(date)?.length ?? 0);
  return {
    total: counts.reduce((sum, n) => sum + n, 0),
    days: counts.filter((n) => n > 0).length,
  };
}

export function morningReport(
  nextDay: Outcomes,
  workouts: ReadonlyMap<number, readonly unknown[]> | null,
  includeNextDayHrv = true,
) {
  const { rows } = nextDay;
  if (!rows.length) return "";
  const sentences: string[] = [];
  if (workouts) {
    const { total, days } = matchedWorkoutCounts(rows, workouts);
    const when =
      rows.length === 1 ? "that day" : `${days} of ${rows.length} matched days`;
    sentences.push(
      total
        ? `You logged ${total} workout${total === 1 ? "" : "s"} on ${when}.`
        : "No workouts were found for these dates.",
    );
  }

  if (includeNextDayHrv) {
    const text = nextMorningHrv(
      hrvObservation(rows, "All matched days", nextDay.horizon),
    );
    if (text) sentences.push(text);
  }
  return sentences.join(" ");
}

export function nextMorningHrv(observation: HrvObservation | null) {
  if (!observation || observation.horizon !== 1) return "";
  const { higher, lower, unchanged: same, total: count } = observation;
  const most = Math.max(higher, lower, same);
  if (most > count / 2) {
    const direction =
      higher === most ? "higher" : lower === most ? "lower" : "unchanged";
    return `Your HRV was ${direction} the next morning in ${most} of ${count} comparisons.`;
  } else {
    const frequency = (n: number) =>
      n === 1 ? "once" : n === 2 ? "twice" : n + " times";
    const parts = [
      higher && "higher " + frequency(higher),
      lower && "lower " + frequency(lower),
      same && "unchanged " + frequency(same),
    ].filter(Boolean);
    return (
      "Next-morning HRV was " +
      parts.slice(0, -1).join(", ") +
      " and " +
      parts.at(-1) +
      "."
    );
  }
}
