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

type Reading = { startDate: Date; quantity: number };
type Event = { time: number; paused: boolean };
export type Interval = { rate: number; milliseconds: number };

// Only assign time between consecutive samples, never extrapolate over a gap.
export function heartSeries(
  samples: readonly Reading[],
  start: number,
  end: number,
  changes: Event[],
) {
  const events = [...changes].sort((a, b) => a.time - b.time);
  const readings = new Map<number, number>();
  for (const sample of samples) {
    const time = +sample.startDate;
    const rate = bpm(sample.quantity);
    if (time >= start && time <= end && rate !== null) readings.set(time, rate);
  }
  const intervals: Interval[] = [];
  let previous: { time: number; rate: number } | undefined;
  let paused = false,
    event = 0,
    count = 0,
    sum = 0,
    max = 0;
  for (const [time, rate] of [...readings].sort(([a], [b]) => a - b)) {
    while (event < events.length && events[event].time <= time) {
      paused = events[event++].paused;
      previous = undefined;
    }
    if (paused) continue;
    if (previous && time - previous.time <= 30000)
      intervals.push({
        rate: previous.rate,
        milliseconds: time - previous.time,
      });
    previous = { time, rate };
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
