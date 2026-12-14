import { baselineDays, baselineBefore } from "./baseline";
import {
  isHealthDataAvailableAsync,
  isObjectTypeAvailable,
  WorkoutTypeIdentifier,
  queryCategorySamples,
  queryQuantitySamples,
  requestAuthorization,
} from "@kingstinct/react-native-healthkit";
import { cyclingPower, heartRate, readWorkouts } from "./workouts";
import { windows, nights, type Sample } from "../sleep/nights";
import { heartMetrics } from "./metrics";

const sleep = "HKCategoryTypeIdentifierSleepAnalysis";
const hrv = "HKQuantityTypeIdentifierHeartRateVariabilitySDNN";
const resting = "HKQuantityTypeIdentifierRestingHeartRate";

export async function readHealth(endDay?: number) {
  if (!(await isHealthDataAvailableAsync())) return null;
  const powerAvailable = isObjectTypeAvailable(cyclingPower);
  await requestAuthorization({
    toRead: [
      sleep,
      hrv,
      resting,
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
      queryQuantitySamples(hrv, { ...options(oldest.date), unit: "ms" }),
      queryQuantitySamples(resting, {
        ...options(oldest.date),
        unit: "count/min",
      }),
      readWorkouts(dates[6].date, now, powerAvailable),
    ]);
  const samples = sleepResult.status === "fulfilled" ? sleepResult.value : [];
  const variability = hrvResult.status === "fulfilled" ? hrvResult.value : [];
  const rates = restResult.status === "fulfilled" ? restResult.value : [];
  const hrvDays = groupByDay(variability, oldest.date, +now + 1);
  const rateDays = groupByDay(rates, oldest.date, +now + 1);
  const history = nights(sleepSamples(samples), now, count)
    .reverse()
    .map((night) => ({
      ...night,
      ...heartMetrics(
        night.date,
        now,
        hrvDays.get(night.date) ?? [],
        rateDays.get(night.date) ?? [],
      ),
    }));
  const rows = history
    .slice(-7)
    .map((night, i) => ({
      ...night,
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
  return { rows, failed, history };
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
) {
  const batches = [];
  const end = new Date(date);
  for (let remaining = count; remaining > 0; ) {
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
      filter: { date: { startDate: new Date(first.date), endDate } },
    }),
  ]);
  return nights(sleepSamples(sleepRecords), previous, count, cutoff).map(
    (night) => ({
      ...night,
      ...heartMetrics(night.date, previous, hrvRecords, []),
    }),
  );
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
    rates.set(date, heartMetrics(date, new Date(end), [], group).resting);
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

// Additional trend dates need only heart measurements. The visible week is reused.
export async function readTrendHistory(endExclusive: number, count: number) {
  const dates = windows(new Date(endExclusive - 1), count).reverse();
  if (!dates.length) return [];
  const options = {
    limit: -1,
    filter: {
      date: {
        startDate: new Date(dates[0].date),
        endDate: new Date(endExclusive),
      },
    },
  };
  const [variability, rates] = await Promise.allSettled([
    queryQuantitySamples(hrv, { ...options, unit: "ms" }),
    queryQuantitySamples(resting, { ...options, unit: "count/min" }),
  ]);
  if (variability.status === "rejected" && rates.status === "rejected")
    throw new Error("Missing heart history");
  const byDay = <T extends { startDate: Date }>(
    result: PromiseSettledResult<readonly T[]>,
  ) =>
    groupByDay(
      result.status === "fulfilled" ? result.value : [],
      dates[0].date,
      endExclusive,
    );
  const hrvDays = byDay(variability);
  const rateDays = byDay(rates);
  const end = new Date(endExclusive - 1);
  return dates.map(({ date }) => ({
    date,
    ...heartMetrics(
      date,
      end,
      hrvDays.get(date) ?? [],
      rateDays.get(date) ?? [],
    ),
  }));
}
