import {
  isHealthDataAvailableAsync,
  isObjectTypeAvailable,
  WorkoutTypeIdentifier,
  queryCategorySamples,
  queryQuantitySamples,
  requestAuthorization,
} from "@kingstinct/react-native-healthkit";
import { cyclingPower, readWorkouts } from "./workouts";
import { windows, nights } from "../sleep/nights";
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
  const rows = nights(
    samples.map((sample) => {
      const source = sample.sourceRevision.source;
      return {
        start: +sample.startDate,
        end: +sample.endDate,
        name: source.name,
        bundle: source.bundleIdentifier,
        value: sample.value,
      };
    }),
    now,
  ).map((night) => ({
    ...night,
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
