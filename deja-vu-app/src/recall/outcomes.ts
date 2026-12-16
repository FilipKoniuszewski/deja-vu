import { shiftDay } from "../health/dayNavigation";

export const horizons = [1, 3, 7] as const;
export type Horizon = (typeof horizons)[number];
export type DailyReading = {
  date: number;
  hrv: number | null;
  resting: number | null;
  partial?: boolean;
  count?: number;
};
function pair(before: number | null, after: number | null) {
  if (
    before === null ||
    after === null ||
    !Number.isFinite(before) ||
    !Number.isFinite(after) ||
    before <= 0 ||
    after <= 0
  )
    return null;
  return { before, after, change: after - before };
}
type Pair = ReturnType<typeof pair>;

export function meanPairChange(pairs: readonly { change: number }[]) {
  if (!pairs.length) throw new Error("Mean change requires a complete pair");
  return pairs.reduce((sum, p) => sum + p.change, 0) / pairs.length;
}

function summarize(pairs: Pair[]) {
  const complete = pairs.filter((p) => p !== null);
  return {
    count: complete.length,
    mean: complete.length
      ? complete.reduce((sum, p) => sum + p.change, 0) / complete.length
      : null,
  };
}

function usableHrv(reading?: DailyReading) {
  if (!reading || reading.partial || reading.count === 0) return null;
  return reading.hrv;
}

export function reportHistory(
  rows: readonly Omit<DailyReading, "resting">[],
): DailyReading[] {
  return rows.map(({ date, hrv, partial, count }) => ({
    date,
    hrv,
    partial,
    count,
    resting: null,
  }));
}

// Freeze the same pre-match mean for both readings at every horizon.
function relativeHrv(pair: Pair, baseline?: number | null) {
  if (!pair || !baseline || baseline <= 0 || !Number.isFinite(baseline))
    return null;
  return {
    baseline,
    before: (100 * (pair.before - baseline)) / baseline,
    after: (100 * (pair.after - baseline)) / baseline,
  };
}

// Matches are fixed before follow-up. A missing day is never replaced by the next reading.
export function outcomes(
  matches: readonly { date: number; hrvBaseline?: number | null }[],
  history: readonly DailyReading[],
  reference: number,
  horizon: Horizon,
) {
  const byDate = new Map(history.map((row) => [row.date, row]));
  const rows = matches.map(({ date, hrvBaseline }) => {
    const next = shiftDay(date, horizon);
    const before = byDate.get(date);
    const inRange = next < reference;
    const after = inRange ? byDate.get(next) : undefined;
    const hrv = pair(usableHrv(before), usableHrv(after));
    return {
      date,
      followUp: next,
      inRange,
      hrv,
      relativeHrv: relativeHrv(hrv, hrvBaseline),
      resting: pair(before?.resting ?? null, after?.resting ?? null),
    };
  });
  return {
    rows,
    horizon,
    hrv: summarize(rows.map((r) => r.hrv)),
    resting: summarize(rows.map((r) => r.resting)),
  };
}
export type Outcomes = ReturnType<typeof outcomes>;
