import type { Interval } from "../sleep/nights";
type Reading = {
  startDate: Date;
  quantity: number;
  sourceRevision: { source: { bundleIdentifier: string; name: string } };
};

// Keep a single source per metric and day so mirrored readings do not get two votes.
function selectSource(
  samples: readonly Reading[],
  start: number,
  end: number,
  now: number,
) {
  const groups = new Map<string, Reading[]>();
  for (const sample of samples) {
    const time = +sample.startDate;
    if (
      !(time >= start && time < end && time <= now) ||
      !Number.isFinite(sample.quantity) ||
      sample.quantity <= 0
    )
      continue;
    const id = sample.sourceRevision.source.bundleIdentifier;
    const group = groups.get(id) ?? [];
    group.push(sample);
    groups.set(id, group);
  }
  const apple = (id: string) => Number(id.startsWith("com.apple."));
  const ranked = [...groups].sort(
    ([a, x], [b, y]) =>
      apple(b) - apple(a) || y.length - x.length || a.localeCompare(b),
  );
  return ranked[0]?.[1] ?? [];
}

export function restingMetrics(
  date: number,
  now: Date,
  resting: readonly Reading[],
) {
  const tomorrow = new Date(date).setHours(24);
  const latest = selectSource(resting, date, tomorrow, +now).sort(
    (a, b) => +b.startDate - +a.startDate,
  )[0];
  return {
    resting: latest ? Math.round(latest.quantity) : null,
    restingSource: latest?.sourceRevision.source.name,
  };
}

function duringSleep(
  intervals: readonly Interval[],
  samples: readonly Reading[],
  now: Date,
) {
  if (!intervals.length) return [];
  const eligible = samples.filter(({ startDate }) =>
    intervals.some(({ start, end }) => +startDate >= start && +startDate < end),
  );
  return selectSource(
    eligible,
    intervals[0].start,
    intervals[intervals.length - 1].end,
    +now,
  ).sort((a, b) => +a.startDate - +b.startDate);
}
function mean(values: readonly Reading[]) {
  return values.length
    ? Math.round(values.reduce((sum, r) => sum + r.quantity, 0) / values.length)
    : null;
}

const minimumSleepSamples = 3;
export function comparableSleepingHR(day: {
  sleeping?: number | null;
  sleepingCount?: number;
}) {
  return day.sleeping != null && (day.sleepingCount ?? 0) >= minimumSleepSamples
    ? day.sleeping
    : null;
}

export function sleepingHeart(
  intervals: readonly Interval[],
  samples: readonly Reading[],
  now: Date,
) {
  const values = duringSleep(intervals, samples, now);
  return {
    sleeping: mean(values),
    sleepingSource: values[0]?.sourceRevision.source.name,
    sleepingCount: values.length,
  };
}

export function heartMetrics(
  night: {
    date: number;
    intervals: readonly Interval[];
    reachesLimit?: boolean;
  },
  now: Date,
  variability: readonly Reading[],
  resting: readonly Reading[],
) {
  const values = duringSleep(night.intervals, variability, now);
  const end = night.intervals.at(-1)?.end;
  return {
    hrv: mean(values),
    count: values.length,
    hrvSource: values[0]?.sourceRevision.source.name,
    hrvReadings: values.map(({ startDate, quantity }) => ({
      time: +startDate,
      ms: quantity,
    })),
    ...restingMetrics(night.date, now, resting),
    partial: night.reachesLimit === true || (end !== undefined && end >= +now),
  };
}
