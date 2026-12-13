import {
  isHealthDataAvailableAsync,
  isObjectTypeAvailable,
  WorkoutTypeIdentifier,
  queryCategorySamples,
  queryQuantitySamples,
  requestAuthorization,
} from "@kingstinct/react-native-healthkit";
import { cyclingPower, readWorkouts } from "./workouts";
import { windows, nights, type Sample } from "../sleep/nights";
import { heartMetrics } from "./metrics";

const sleep = "HKCategoryTypeIdentifierSleepAnalysis";
const hrv = "HKQuantityTypeIdentifierHeartRateVariabilitySDNN";
const resting = "HKQuantityTypeIdentifierRestingHeartRate";

export async function readHealth() {
  if (!(await isHealthDataAvailableAsync())) return null;
  const powerAvailable = isObjectTypeAvailable(cyclingPower);
  await requestAuthorization({
    toRead: [
      sleep,
      hrv,
      resting,
      WorkoutTypeIdentifier,
      ...(powerAvailable ? ([cyclingPower] as const) : []),
    ],
  });
  const now = new Date();
  const oldest = windows(now)[6];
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
      readWorkouts(oldest.date, now, powerAvailable),
    ]);
  const samples = sleepResult.status === "fulfilled" ? sleepResult.value : [];
  const variability = hrvResult.status === "fulfilled" ? hrvResult.value : [];
  const rates = restResult.status === "fulfilled" ? restResult.value : [];
  const rows = nights(sleepSamples(samples), now).map((night) => ({
    ...night,
    refreshedAt: now,
    workouts:
      workoutResult.status === "fulfilled"
        ? (workoutResult.value.get(night.date) ?? [])
        : null,
    ...heartMetrics(night.date, now, variability, rates),
  }));
  const failed = ["sleep", "HRV", "resting heart rate", "workouts"].filter(
    (_, i) =>
      [sleepResult, hrvResult, restResult, workoutResult][i].status ===
      "rejected",
  );
  return { rows, failed };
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
