import { baselineBefore } from "./baseline";
export function plot(
  values: readonly (number | null)[],
  width: number,
  height: number,
  minSpan: number,
  domain = values,
  { connectGaps = false } = {},
) {
  const observed = values.filter((value): value is number => value !== null);
  if (!observed.length) return null;
  const present = domain.filter((value): value is number => value !== null);
  if (!present.length) return null;
  const low = Math.min(...present),
    high = Math.max(...present);
  const span = Math.max(minSpan, high - low);
  const mid = (low + high) / 2;
  const step = width / values.length;
  const points = values.map((value, i) =>
    value === null
      ? null
      : {
          x: (i + 0.5) * step,
          y: height * (0.5 - (value - mid) / span),
        },
  );
  const segments = points.flatMap((p, i) => {
    if (!p) return [];
    let j = i + 1;
    // Bridge only the drawn line. Keep empty slots for selection and averages.
    if (connectGaps) while (points[j] === null) j++;
    const next = points[j];
    if (!next) return [];
    const dx = next.x - p.x,
      dy = next.y - p.y;
    const length = Math.hypot(dx, dy);
    return [
      {
        index: i,
        left: (p.x + next.x - length) / 2,
        top: (p.y + next.y) / 2 - 1,
        width: length,
        angle: Math.atan2(dy, dx),
      },
    ];
  });
  return {
    low: Math.min(...observed),
    high: Math.max(...observed),
    points,
    segments,
  };
}

export type TrendDay = {
  date: number;
  hrv: number | null;
  resting: number | null;
  count: number;
  partial: boolean;
};
export const spans = [7, 30, 90, 365] as const;
export type Span = (typeof spans)[number];

function mean(values: (number | null)[]) {
  const valid = values.filter((v) => v !== null);
  return valid.length
    ? Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * 10) / 10
    : null;
}

export function trendPoints(
  days: TrendDay[],
  weekly: boolean,
  offset = 0,
  fitness?: ReadonlyMap<number, number>,
) {
  const groups: TrendDay[][] = [];
  for (const d of days.slice(offset)) {
    if (!weekly || !groups.length || new Date(d.date).getDay() === 1)
      groups.push([]);
    groups[groups.length - 1].push(d);
  }
  let lastFitness: { date: number; value: number } | null = null;
  if (fitness && groups.length) {
    for (const [date, value] of fitness) {
      if (date < groups[0][0].date && (!lastFitness || date > lastFitness.date))
        lastFitness = { date, value };
    }
  }
  return groups.map((group) => {
    const baseline = baselineBefore(days, offset);
    offset += group.length;
    const last = group[group.length - 1];
    const estimates = group.map(({ date }) => {
      const value = fitness?.get(date) ?? null;
      if (value !== null) lastFitness = { date, value };
      return value;
    });
    const hrv = group.map((d) => d.hrv),
      resting = group.map((d) => d.resting);
    return {
      ...last,
      baseline,
      start: group[0].date,
      vo2: mean(estimates),
      vo2Days: estimates.filter((v) => v !== null).length,
      lastFitness,
      hrv: mean(hrv),
      resting: mean(resting),
      length: group.length,
      hrvDays: hrv.filter((n) => n !== null).length,
      restingDays: resting.filter((n) => n !== null).length,
    };
  });
}

export function movingMean(values: (number | null)[]) {
  return values.map((_, i) => {
    if (i < 6) return null;
    const window = values.slice(i - 6, i + 1);
    return window.includes(null) ? null : mean(window);
  });
}
