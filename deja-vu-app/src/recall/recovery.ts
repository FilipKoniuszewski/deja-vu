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

const loadNames = [
  "Low load",
  "Typical load",
  "High load",
  "No workouts found",
] as const;
export function recoverySummary(
  report: Pick<Outcomes, "rows">,
  scores: ReadonlyMap<number, Scores>,
  loads?: Loads,
) {
  const pairs = report.rows.flatMap((row) => {
    if (!row.inRange) return [];
    const before = scores.get(row.date),
      after = scores.get(row.followUp);
    return before && after
      ? [{ before, after, load: loads?.get(row.date)?.name }]
      : [];
  });
  function counts(rows: typeof pairs, key: keyof Scores) {
    let better = 0,
      worse = 0;
    for (const { before, after } of rows) {
      const delta = (after[key] - before[key]) * (key === "soreness" ? -1 : 1);
      if (delta > 0) better++;
      if (delta < 0) worse++;
    }
    return {
      better,
      worse,
      same: rows.length - better - worse,
      total: rows.length,
    };
  }
  const byLoad = loads
    ? loadNames.flatMap((name) => {
        const rows = pairs.filter((p) => p.load === name);
        return rows.length >= minimumRecoveryPairs
          ? [{ name, ...counts(rows, "rested") }]
          : [];
      })
    : [];
  return {
    total: pairs.length,
    rested: counts(pairs, "rested"),
    byLoad,
    metrics: fields.map(([key, label]) => ({
      key,
      label,
      ...counts(pairs, key),
    })),
  };
}

export function restedText(
  counts: ReturnType<typeof recoverySummary>["rested"],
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
