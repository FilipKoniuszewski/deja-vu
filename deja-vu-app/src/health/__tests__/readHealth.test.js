import { expect, mock, test } from "bun:test";
const startDate = new Date();
startDate.setHours(0, 0, 0, 0);
const sourceRevision = {
  source: { name: "AutoSleep", bundleIdentifier: "test.autosleep" },
};
const requestAuthorization = mock(async () => true);
const queryQuantitySamples = mock(async (type, { unit }) => {
  if (type.endsWith("SDNN")) throw new Error("Unavailable");
  return [{ startDate, sourceRevision, quantity: 52 }];
});
const queryWorkoutSamples = mock(async () => []);
const isObjectTypeAvailable = mock(() => true);
mock.module("@kingstinct/react-native-healthkit", () => ({
  queryWorkoutSamples,
  isObjectTypeAvailable,
  WorkoutTypeIdentifier: "HKWorkoutTypeIdentifier",
  WorkoutActivityType: { cycling: 13, 13: "cycling", 37: "running" },
  isHealthDataAvailableAsync: async () => true,
  requestAuthorization,
  queryCategorySamples: async () => [
    {
      startDate: new Date(+startDate - 3600000),
      endDate: startDate,
      sourceRevision,
      value: 1,
    },
  ],
  queryQuantitySamples,
}));
test("a failed HRV read preserves sleep and resting HR, with read-only permissions", async () => {
  const { readHealth } = await import("../readHealth");
  const result = await readHealth();
  expect(result.failed).toEqual(["HRV"]);
  expect(result.rows).toHaveLength(7);
  expect(result.rows[0]).toMatchObject({ minutes: 60, hrv: null, resting: 52 });
  expect(requestAuthorization.mock.calls[0][0]).toEqual({
    toRead: [
      "HKCategoryTypeIdentifierSleepAnalysis",
      "HKQuantityTypeIdentifierHeartRateVariabilitySDNN",
      "HKQuantityTypeIdentifierRestingHeartRate",
      "HKWorkoutTypeIdentifier",
      "HKQuantityTypeIdentifierCyclingPower",
    ],
  });
  expect(
    queryQuantitySamples.mock.calls.map(([, options]) => options.unit),
  ).toEqual(["ms", "count/min"]);
});

const yesterday = new Date(startDate);
yesterday.setDate(yesterday.getDate() - 1);
function session(uuid, hour, workoutActivityType = 13) {
  const time = new Date(yesterday);
  time.setHours(hour);
  return {
    uuid,
    startDate: time,
    workoutActivityType,
    sourceRevision,
    duration: { quantity: 3601 },
    totalDistance: { quantity: 23456 },
    getStatistic: mock(async () => ({ averageQuantity: { quantity: 210.6 } })),
  };
}

test("multiple sessions use local start date, chronological order and distinct UUIDs", async () => {
  const { readHealth } = await import("../readHealth");
  const run = session("run", 23, 37),
    ride = session("ride", 7);
  queryWorkoutSamples.mockResolvedValueOnce([
    run,
    ride,
    ride,
    session("old", -200),
    session("future", 100),
  ]);
  const { rows } = await readHealth();
  expect(rows[0].workouts).toEqual([]);
  expect(rows[1].workouts.map((w) => w.id)).toEqual(["ride", "run"]);
  expect(rows[1].workouts[0]).toMatchObject({
    activity: "Cycling",
    meters: 23456,
    seconds: 3601,
    watts: 211,
  });
  expect(ride.getStatistic).toHaveBeenCalledTimes(1);
  expect(ride.getStatistic).toHaveBeenCalledWith(
    "HKQuantityTypeIdentifierCyclingPower",
    "W",
  );
  expect(run.getStatistic).not.toHaveBeenCalled();
});
test("failed power read preserves the workout with unknown distance and watts", async () => {
  const { readHealth } = await import("../readHealth");
  const ride = session("ride", 10);
  ride.totalDistance = undefined;
  ride.getStatistic.mockRejectedValueOnce(new Error("Unavailable"));
  queryWorkoutSamples.mockResolvedValueOnce([ride]);
  const { rows } = await readHealth();
  expect(rows[1].workouts).toHaveLength(1);
  expect(rows[1].workouts[0]).toMatchObject({ meters: null, watts: null });
});
test("omit unsupported cycling power permission and keep sleep when workouts fail", async () => {
  const { readHealth } = await import("../readHealth");
  isObjectTypeAvailable.mockReturnValueOnce(false);
  queryWorkoutSamples.mockRejectedValueOnce(new Error("Unavailable"));
  const { failed, rows } = await readHealth();
  expect(requestAuthorization.mock.calls.at(-1)[0].toRead).not.toContain(
    "HKQuantityTypeIdentifierCyclingPower",
  );
  expect(failed).toContain("workouts");
  expect(rows[0]).toMatchObject({ workouts: null, minutes: 60, resting: 52 });
});
