import type { Interval } from "../health/zones";

// Thirds of observed time, not elapsed time. Split a long interval across boundaries.
export function heartThirds(intervals: Interval[]) {
  const total = intervals.reduce((sum, r) => sum + r.milliseconds, 0);
  if (!Number.isFinite(total) || total < 180000 || intervals.length < 9) return;
  const means = [0, 0, 0];
  let offset = 0;
  for (const { rate, milliseconds } of intervals) {
    if (!(rate > 0 && Number.isFinite(rate) && milliseconds > 0)) return;
    for (let i = 0; i < 3; i++) {
      const overlap =
        Math.min(offset + milliseconds, ((i + 1) * total) / 3) -
        Math.max(offset, (i * total) / 3);
      if (overlap > 0) means[i] += (rate * overlap) / (total / 3);
    }
    offset += milliseconds;
  }
  return means.map(Math.round);
}

// Only describe sample spread when readings span most of the workout.
// Keep zero watts (coasting). Never extrapolate or classify its structure.
export function powerSpread(
  samples: readonly { startDate: Date; quantity: number }[],
  start: number,
  end: number,
) {
  if (!(end > start)) return;
  const blocks = new Set<number>(),
    readings = new Map<number, number>();
  for (const sample of samples) {
    const t = +sample.startDate;
    if (
      !(
        t >= start &&
        t < end &&
        sample.quantity >= 0 &&
        Number.isFinite(sample.quantity)
      )
    )
      continue;
    blocks.add(Math.floor((10 * (t - start)) / (end - start)));
    readings.set(t, sample.quantity);
  }
  if (blocks.size < 8 || readings.size < 30) return;
  const values = [...readings.values()].sort((a, b) => a - b);
  const percentile = (p: number) =>
    Math.round(values[Math.floor((values.length - 1) * p)]);
  return [percentile(0.25), percentile(0.75)];
}
