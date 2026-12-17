import {
  eligibleMorning,
  fields,
  localDay,
  type Entry,
  type Scores,
} from "../checkin/morning";
import { readMorning } from "../checkin/store";
import { shiftDay } from "../health/dayNavigation";
import { horizons, type Horizon, type Outcomes } from "./outcomes";
import type { Context } from "./reportObservations";
import type { classifyDailyLoads } from "./dailyLoad";

export const minimumRecoveryPairs = 3;
export type Loads = ReturnType<typeof classifyDailyLoads>;

// Only inspect the fixed matches and their possible follow-ups, independent of
// the reference check-in. Keep notes separate from aggregate calculations.
export async function readReportMornings(
  matches: readonly { date: number }[],
  reference: number,
  signal: AbortSignal,
  read: (key: string) => Promise<Entry | null> = readMorning,
  periods: readonly Horizon[] = horizons,
) {
  const matched = new Set(
    matches.map((m) => m.date).filter((date) => date < reference),
  );
  const dates = new Set(matched);
  const notes = new Map<number, string>();
  for (const date of matched) {
    for (const horizon of periods) {
      const after = shiftDay(date, horizon);
      if (after >= reference) continue;
      dates.add(after);
    }
  }
  const scores = new Map<number, Scores>();
  const keys = [...dates];
  let failures = 0;
  for (let i = 0; i < keys.length && !signal.aborted; i += 8) {
    await Promise.all(
      keys.slice(i, i + 8).map(async (date) => {
        let entry: Entry | null;
        try {
          entry = await read(localDay(new Date(date)));
        } catch {
          failures++;
          return;
        }
        if (
          !signal.aborted &&
          eligibleMorning(entry, date, new Date(date).setHours(12))
        ) {
          scores.set(date, entry.scores);
          if (matched.has(date) && entry.note.trim())
            notes.set(date, entry.note);
        }
      }),
    );
  }
  // A locked Keychain can fail every read. Preserve the retry action in that case.
  if (!signal.aborted && failures && failures === keys.length)
    throw new Error("Morning entries unavailable");
  return { scores, notes, incomplete: failures > 0 };
}

export function ratingPairs(
  rows: Outcomes["rows"],
  scores: ReadonlyMap<number, Scores>,
) {
  return rows.flatMap(({ date, followUp, inRange }) => {
    if (!inRange) return [];
    const before = scores.get(date);
    const after = scores.get(followUp);
    return before && after ? [{ date, followUp, before, after }] : [];
  });
}

type RatingGroup = {
  context: Context;
  inRangeDays: number;
  ratings: ReturnType<typeof ratingPairs>;
};

export function estimatedOn(date: number, context: Context, loads?: Loads) {
  const load = loads?.get(date);
  return load?.name === context && "estimated" in load && load.estimated;
}

export function ratingDirection(change: number, lowerIsBetter: boolean) {
  const delta = lowerIsBetter ? -change : change;
  return delta > 0 ? "better" : delta < 0 ? "worse" : "same";
}

// Preserve the signed score difference even when a lower score is preferable.
export function ratingObservation<Key extends keyof Scores>(
  metric: Key,
  { context, inRangeDays, ratings }: RatingGroup,
  horizon: Horizon,
  loads?: Loads,
) {
  const lowerIsBetter = metric === "soreness";
  const pairs = ratings.flatMap(({ date, followUp, before, after }) => {
    const start = before[metric];
    const end = after[metric];
    if (start == null || end == null) return [];
    return [
      {
        date,
        followUp,
        before: start,
        after: end,
        change: end - start,
        estimatedLoad: estimatedOn(date, context, loads),
      },
    ];
  });
  const counts = { better: 0, worse: 0, same: 0 };
  for (const { change } of pairs)
    counts[ratingDirection(change, lowerIsBetter)]++;
  const total = pairs.length;
  return {
    metric,
    context,
    horizon,
    lowerIsBetter,
    ...counts,
    total,
    inRangeDays,
    unpairedDays: inRangeDays - total,
    estimatedLoad: pairs.some((pair) => pair.estimatedLoad),
    pairs,
  };
}

const loadNames = [
  "Low load",
  "Typical load",
  "High load",
  "No workouts found",
] as const;
export function recoverySummary(
  report: Pick<Outcomes, "rows" | "horizon">,
  scores: ReadonlyMap<number, Scores>,
  loads?: Loads,
) {
  const rows = report.rows.filter((row) => row.inRange);
  function observations(context: Context, days: typeof rows) {
    const group = {
      context,
      inRangeDays: days.length,
      ratings: ratingPairs(days, scores),
    };
    const metrics = fields.map(([key, label]) => ({
      label,
      ...ratingObservation(key, group, report.horizon, loads),
    }));
    const rested = metrics.find((item) => item.metric === "rested")!;
    return { rested, metrics };
  }
  const { rested, metrics } = observations("All matched days", rows);
  const byLoad = loads
    ? loadNames.flatMap((name) => {
        const days = rows.filter((row) => loads.get(row.date)?.name === name);
        const group = observations(name, days);
        return group.rested.total >= minimumRecoveryPairs
          ? [{ name, ...group.rested, metrics: group.metrics }]
          : [];
      })
    : [];
  return { total: rested.total, rested, byLoad, metrics };
}

export function restedText(
  counts: Pick<
    ReturnType<typeof ratingObservation>,
    "better" | "worse" | "same" | "total"
  >,
  horizon: Horizon,
) {
  const { better, worse, same, total } = counts;
  if (total < minimumRecoveryPairs) return null;
  const when = horizon === 1 ? "the next morning" : horizon + " days later";
  const direction =
    better > total / 2
      ? "more"
      : worse > total / 2
        ? "less"
        : same > total / 2
          ? "equally"
          : null;
  if (!direction)
    return `How rested you felt ${when} varied across ${total} comparisons.`;
  return `You felt ${direction} rested ${when} in ${Math.max(better, worse, same)} of ${total} comparisons.`;
}
