import { standard, swimFallback } from "./intensity";
export type Boundaries = [number, number, number, number];

export function isBoundaries(value: unknown): value is Boundaries {
  return (
    Array.isArray(value) &&
    value.length === 4 &&
    value.every(
      (n, i) =>
        Number.isInteger(n) &&
        n > 1 &&
        n <= 999 &&
        (i === 0 || n > value[i - 1]),
    )
  );
}

export function bpm(value?: number) {
  return value !== undefined && Number.isFinite(value) && value >= 1
    ? Math.round(value)
    : null;
}

type Reading = { startDate: Date; quantity: number; measuredUntil?: number };
type Event = { time: number; paused: boolean };
export type Interval = { rate: number; milliseconds: number; measured?: true };

// Explicit spans come only from individual HealthKit quantities, never series parents.
export function heartSeries(
  samples: readonly Reading[],
  start: number,
  end: number,
  changes: Event[],
  gapSeconds: number = standard.gap,
) {
  const events = [...changes].sort((a, b) => a.time - b.time);
  const readings = new Map<number, { rate: number; until: number }>();
  for (const sample of samples) {
    const time = +sample.startDate;
    const rate = bpm(sample.quantity);
    if (!Number.isFinite(time) || rate === null || time > end) continue;
    const stop = sample.measuredUntil ?? time;
    const until = Number.isFinite(stop)
      ? Math.min(end, Math.max(time, stop))
      : time;
    if (time < start && until <= start) continue;
    const from = Math.max(start, time);
    const previous = readings.get(from);
    if (!previous || until >= previous.until)
      readings.set(from, { rate, until });
  }
  const intervals: Interval[] = [];
  let paused = false,
    event = 0,
    count = 0,
    sum = 0,
    max = 0;
  const ordered = [...readings].sort(([a], [b]) => a - b);
  for (const [index, [time, { rate, until }]] of ordered.entries()) {
    while (event < events.length && events[event].time <= time)
      paused = events[event++].paused;
    const next = ordered[index + 1]?.[0];
    const stop = Math.min(until, next ?? end);
    // Clip an explicit span against recorded pauses and the next reading.
    let cursor = time,
      activeMs = 0;
    const activeAtStart = !paused;
    while (event < events.length && events[event].time <= stop) {
      const change = events[event++];
      if (!paused) activeMs += change.time - cursor;
      paused = change.paused;
      cursor = change.time;
    }
    if (!paused) activeMs += stop - cursor;
    if (!activeAtStart && !activeMs) continue;
    if (activeMs)
      intervals.push({ rate, milliseconds: activeMs, measured: true });
    // Only bridge genuinely short gaps with no intervening pause or resume.
    if (
      next !== undefined &&
      next > stop &&
      !paused &&
      (events[event]?.time ?? Infinity) > next &&
      next - stop <= gapSeconds * 1000
    )
      intervals.push({ rate, milliseconds: next - stop });
    count++;
    sum += rate;
    max = Math.max(max, rate);
  }
  return {
    intervals,
    average: count ? Math.round(sum / count) : null,
    maximum: max || null,
  };
}

export function timeInZones(intervals: Interval[], boundaries: Boundaries) {
  const totals = [0, 0, 0, 0, 0];
  for (const { rate, milliseconds } of intervals) {
    const zone = boundaries.filter((lower) => rate >= lower).length;
    totals[zone] += milliseconds;
  }
  return totals;
}

// Intervals have already been split at pause and resume events.
export function selectIntervals(
  intervals: Interval[],
  seconds: number,
  swimming: boolean,
) {
  if (!swimming) return { intervals, policy: standard };
  const normal = intervals.filter(
    (i) => i.measured || i.milliseconds <= standard.gap * 1000,
  );
  const total = (items: Interval[]) =>
    items.reduce((sum, i) => sum + i.milliseconds, 0);
  if (total(normal) >= seconds * 1000 * standard.minimum)
    return { intervals: normal, policy: standard };
  const extended = intervals.filter(
    (i) => i.measured || i.milliseconds <= swimFallback.gap * 1000,
  );
  // Long gaps can include unrecorded stops. Never count more than active duration.
  if (total(extended) > seconds * 1000 + 500) {
    if (total(normal) >= seconds * 1000 * swimFallback.minimum)
      return {
        intervals: normal,
        policy: { ...swimFallback, gap: standard.gap } as const,
      };
  }
  return { intervals: extended, policy: swimFallback };
}
