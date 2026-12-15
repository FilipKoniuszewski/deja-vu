import { baselineDays, baselineBefore } from "./baseline";
import {
  isHealthDataAvailableAsync,
  isObjectTypeAvailable,
  WorkoutTypeIdentifier,
  queryCategorySamples,
  queryQuantitySamples,
  requestAuthorization,
} from "@kingstinct/react-native-healthkit";
import {
  cyclingPower,
  heartRate,
  readWorkouts,
  resetLoadCache,
} from "./workouts";
import { windows, nights, type Sample, type Interval } from "../sleep/nights";
import {
  comparableSleepingHR,
  heartMetrics,
  restingMetrics,
  sleepingHeart,
} from "./metrics";

const sleep = "HKCategoryTypeIdentifierSleepAnalysis";
const hrv = "HKQuantityTypeIdentifierHeartRateVariabilitySDNN";
const vo2Max = "HKQuantityTypeIdentifierVO2Max";
const resting = "HKQuantityTypeIdentifierRestingHeartRate";

export async function readHealth(endDay?: number) {
  if (!(await isHealthDataAvailableAsync())) return null;
  resetLoadCache();
  const powerAvailable = isObjectTypeAvailable(cyclingPower);
  await requestAuthorization({
    toRead: [
      sleep,
      hrv,
      resting,
      vo2Max,
      heartRate,
      WorkoutTypeIdentifier,
      ...(powerAvailable ? ([cyclingPower] as const) : []),
    ],
  });
  const now = new Date(
    Math.min(
      Date.now(),
      endDay === undefined
        ? Infinity
        : new Date(endDay).setHours(23, 59, 59, 999),
    ),
  );
  const count = 7 + baselineDays;
  const dates = windows(now, count);
  const oldest = dates[count - 1];
  const options = (start: number) => ({
    limit: -1,
    filter: { date: { startDate: new Date(start), endDate: now } },
  });
  const [sleepResult, hrvResult, restResult, workoutResult] =
    await Promise.allSettled([
      queryCategorySamples(sleep, options(oldest.start)),
      queryQuantitySamples(hrv, { ...options(oldest.start), unit: "ms" }),
      queryQuantitySamples(resting, {
        ...options(oldest.date),
        unit: "count/min",
      }),
      readWorkouts(dates[6].date, now, powerAvailable),
    ]);
  const samples = sleepResult.status === "fulfilled" ? sleepResult.value : [];
  const variability = hrvResult.status === "fulfilled" ? hrvResult.value : [];
  const rates = restResult.status === "fulfilled" ? restResult.value : [];
  const history = summarizeNights(
    nights(sleepSamples(samples), now, count),
    now,
    variability,
    rates,
  ).reverse();
  // Only the visible week needs raw heart rates. Avoid fetching daytime workouts.
  const visible = history.slice(-7);
  const sleeping = await Promise.allSettled(
    visible.map(async ({ intervals }) => {
      if (!intervals.length) return sleepingHeart([], [], now);
      const samples = await queryQuantitySamples(heartRate, {
        limit: -1,
        unit: "count/min",
        filter: {
          date: {
            startDate: new Date(intervals[0].start),
            endDate: new Date(intervals[intervals.length - 1].end),
          },
        },
      });
      return sleepingHeart(intervals, samples, now);
    }),
  );
  const rows = visible
    .map((night, i) => ({
      ...night,
      ...(sleeping[i].status === "fulfilled"
        ? sleeping[i].value
        : sleepingHeart([], [], now)),
      baseline: baselineBefore(history, baselineDays + i),
      refreshedAt: now,
      workouts:
        workoutResult.status === "fulfilled"
          ? (workoutResult.value.get(night.date) ?? [])
          : null,
    }))
    .reverse();
  const failed = ["sleep", "HRV", "resting heart rate", "workouts"].filter(
    (_, i) =>
      [sleepResult, hrvResult, restResult, workoutResult][i].status ===
      "rejected",
  );
  if (sleeping.some((r) => r.status === "rejected"))
    failed.push("sleeping heart rate");
  return { rows, failed, history };
}

function summarizeNights(
  rows: ReturnType<typeof nights>,
  now: Date,
  variability: Parameters<typeof heartMetrics>[2],
  rates: Parameters<typeof heartMetrics>[3],
) {
  const hrvDays = groupByDay(variability, -Infinity, Infinity);
  const rateDays = groupByDay(rates, -Infinity, Infinity);
  return rows.map((night) => {
    const previous = new Date(night.date);
    previous.setDate(previous.getDate() - 1);
    const samples = [
      ...(hrvDays.get(+previous) ?? []),
      ...(hrvDays.get(night.date) ?? []),
    ];
    return {
      ...night,
      ...heartMetrics(night, now, samples, rateDays.get(night.date) ?? []),
    };
  });
}

function sleepSamples(
  samples: readonly {
    startDate: Date;
    endDate: Date;
    value: number;
    sourceRevision: { source: { name: string; bundleIdentifier: string } };
  }[],
): Sample[] {
  return samples.map(
    ({ startDate, endDate, value, sourceRevision: { source } }) => ({
      start: +startDate,
      end: +endDate,
      value,
      name: source.name,
      bundle: source.bundleIdentifier,
    }),
  );
}

// Limit the native payload and the number of samples scanned per night.
export async function readEarlierMornings(
  date: number,
  count: number,
  cutoff: Date,
  signal?: AbortSignal,
) {
  const batches = [];
  const end = new Date(date);
  for (let remaining = count; remaining > 0; ) {
    if (signal?.aborted) throw new Error("Search cancelled");
    const size = Math.min(31, remaining);
    const batch = await readMorningBatch(+end, size, cutoff);
    batches.push(...batch);
    end.setDate(end.getDate() - size);
    remaining -= size;
  }
  return batches;
}

async function readMorningBatch(date: number, count: number, cutoff: Date) {
  const endDate = new Date(date);
  const previous = new Date(date);
  previous.setMilliseconds(-1);
  const first = windows(previous, count)[count - 1];
  const [sleepRecords, hrvRecords] = await Promise.all([
    queryCategorySamples(sleep, {
      limit: -1,
      filter: { date: { startDate: new Date(first.start), endDate } },
    }),
    queryQuantitySamples(hrv, {
      limit: -1,
      unit: "ms",
      filter: { date: { startDate: new Date(first.start), endDate } },
    }),
  ]);
  return summarizeNights(
    nights(sleepSamples(sleepRecords), previous, count, cutoff),
    previous,
    hrvRecords,
    [],
  );
}

// Query only candidate sleep windows. Keep gaps out of the mean even if the
// native date predicate also returns readings from a wake break.
export async function readSleepingRates(
  nights: readonly { date: number; intervals: readonly Interval[] }[],
  signal: AbortSignal,
) {
  const rates = new Map<number, number>();
  const candidates = nights.filter((n) => n.intervals.length);
  for (let i = 0; i < candidates.length; i += 21) {
    if (signal.aborted) break;
    const batch = candidates.slice(i, i + 21);
    const filters = batch.map(({ intervals }) => ({
      date: {
        startDate: new Date(intervals[0].start),
        endDate: new Date(intervals[intervals.length - 1].end),
      },
    }));
    const samples = await queryQuantitySamples(heartRate, {
      unit: "count/min",
      limit: -1,
      filter: filters.length === 1 ? filters[0] : { OR: filters },
    });
    if (signal.aborted) break;
    const byDate = groupByDay(samples, -Infinity, Infinity);
    for (const { date, intervals } of batch) {
      const previous = new Date(date);
      previous.setDate(previous.getDate() - 1);
      const readings = [
        ...(byDate.get(+previous) ?? []),
        ...(byDate.get(date) ?? []),
      ];
      const sleeping = comparableSleepingHR(
        sleepingHeart(
          intervals,
          readings,
          new Date(intervals[intervals.length - 1].end),
        ),
      );
      if (sleeping !== null) rates.set(date, sleeping);
    }
  }
  return rates;
}

export async function readMatchedWorkouts(date: number) {
  // Exclude workouts carried over from yesterday and those starting at next midnight.
  const end = new Date(date);
  end.setHours(24, 0, 0, -1);
  const days = await readWorkouts(
    date,
    end,
    isObjectTypeAvailable(cyclingPower),
  );
  return days.get(date) ?? [];
}

// Called only after matching, when the user opens historical outcomes.
export async function readRestingHistory(start: number, end: number) {
  const samples = await queryQuantitySamples(resting, {
    limit: -1,
    unit: "count/min",
    filter: { date: { startDate: new Date(start), endDate: new Date(end) } },
  });
  const groups = groupByDay(samples, start, end);
  const rates = new Map<number, number | null>();
  for (const [date, group] of groups) {
    rates.set(date, restingMetrics(date, new Date(end), group).resting);
  }
  return rates;
}

function groupByDay<T extends { startDate: Date }>(
  samples: readonly T[],
  start: number,
  end: number,
) {
  const groups = new Map<number, T[]>();
  for (const sample of samples) {
    const date = new Date(sample.startDate).setHours(0, 0, 0, 0);
    if (date < start || date >= end) continue;
    const group = groups.get(date) ?? [];
    group.push(sample);
    groups.set(date, group);
  }
  return groups;
}

// Use the same sleep intervals for every trend range, including the oldest night.
export async function readTrendHistory(endExclusive: number, count: number) {
  if (!count) return [];
  const end = new Date(endExclusive - 1);
  const first = windows(end, count)[count - 1];
  const options = {
    limit: -1,
    filter: {
      date: {
        startDate: new Date(first.start),
        endDate: new Date(endExclusive),
      },
    },
  };
  const [sleepRecords, variability, rates] = await Promise.allSettled([
    queryCategorySamples(sleep, options),
    queryQuantitySamples(hrv, { ...options, unit: "ms" }),
    queryQuantitySamples(resting, { ...options, unit: "count/min" }),
  ]);
  if (
    (sleepRecords.status === "rejected" || variability.status === "rejected") &&
    rates.status === "rejected"
  )
    throw new Error("Missing heart history");
  const rows = nights(
    sleepSamples(sleepRecords.status === "fulfilled" ? sleepRecords.value : []),
    end,
    count,
  );
  return summarizeNights(
    rows,
    end,
    variability.status === "fulfilled" ? variability.value : [],
    rates.status === "fulfilled" ? rates.value : [],
  ).reverse();
}

// Full-day resting HR stays separate for follow-up reports.
export async function readMorningRates(start: number, cutoff: Date) {
  const samples = await queryQuantitySamples(resting, {
    limit: -1,
    unit: "count/min",
    filter: { date: { startDate: new Date(start), endDate: cutoff } },
  });
  const groups = groupByDay(samples, start, +cutoff + 1);
  const rates = new Map<number, number | null>();
  for (const [date, group] of groups) {
    const limit = new Date(date);
    limit.setHours(
      cutoff.getHours(),
      cutoff.getMinutes(),
      cutoff.getSeconds(),
      cutoff.getMilliseconds(),
    );
    const eligible = group.filter((r) => +r.endDate <= +limit);
    rates.set(date, restingMetrics(date, limit, eligible).resting);
  }
  return rates;
}

// Cardio fitness estimates are sparse. Read once per Trends visit for all ranges.
export async function readCardioFitness(start: number, end: number) {
  const samples = await queryQuantitySamples(vo2Max, {
    unit: "ml/(kg*min)",
    limit: -1,
    filter: { date: { startDate: new Date(start), endDate: new Date(end) } },
  });
  const latest = new Map<number, { time: number; value: number }>();
  for (const { startDate, quantity } of samples) {
    const time = +startDate;
    if (
      !(time >= start && time < end) ||
      !Number.isFinite(quantity) ||
      quantity <= 0
    )
      continue;
    const date = new Date(time).setHours(0, 0, 0, 0);
    if ((latest.get(date)?.time ?? -Infinity) < time)
      latest.set(date, { time, value: quantity });
  }
  return new Map(Array.from(latest, ([date, { value }]) => [date, value]));
}
