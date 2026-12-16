export const horizons = [1, 3, 7] as const;
export type Horizon = (typeof horizons)[number];
export type DailyReading = {
  date: number;
  hrv: number | null;
  resting: number | null;
};
function pair(before: number | null, after: number | null) {
  if (before === null || after === null) return null;
  return { before, after, change: after - before };
}
type Pair = ReturnType<typeof pair>;

function summarize(pairs: Pair[]) {
  const complete = pairs.filter((p) => p !== null);
  return {
    count: complete.length,
    mean: complete.length
      ? complete.reduce((sum, p) => sum + p.change, 0) / complete.length
      : null,
  };
}

// Matches are fixed before follow-up. A missing day is never replaced by the next reading.
export function outcomes(
  matches: readonly { date: number }[],
  history: readonly DailyReading[],
  reference: number,
  horizon: Horizon,
) {
  const byDate = new Map(history.map((row) => [row.date, row]));
  const rows = matches.map(({ date }) => {
    const next = new Date(date);
    next.setDate(next.getDate() + horizon);
    const before = byDate.get(date);
    const inRange = +next < reference;
    const after = inRange ? byDate.get(+next) : undefined;
    return {
      date,
      followUp: +next,
      inRange,
      hrv: pair(before?.hrv ?? null, after?.hrv ?? null),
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
