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

test("historical search reads sleep and HRV without fetching workouts or the selected date", async () => {
  const { readEarlierMornings } = await import("../readHealth");
  const before = queryWorkoutSamples.mock.calls.length;
  const previous = new Date(yesterday);
  previous.setHours(3);
  queryQuantitySamples.mockResolvedValueOnce([
    { startDate: previous, sourceRevision, quantity: 46 },
  ]);
  const queryIndex = queryQuantitySamples.mock.calls.length;
  for (let i = 1; i < 12; i++) queryQuantitySamples.mockResolvedValueOnce([]);
  const rows = await readEarlierMornings(
    +startDate,
    365,
    new Date(+startDate + 8 * 3600000),
  );
  expect(rows.length).toBe(365);
  for (const [index, row] of rows.entries()) {
    const expected = new Date(startDate);
    expected.setDate(expected.getDate() - index - 1);
    expect(row.date).toBe(+expected);
  }
  expect(rows[0]).toMatchObject({ date: +yesterday, hrv: 46, count: 1 });
  expect(
    queryQuantitySamples.mock.calls[queryIndex][1].filter.date.endDate,
  ).toEqual(startDate);
  expect(queryWorkoutSamples.mock.calls.length).toBe(before);
});

test("matched days include all unique workouts starting that local day only", async () => {
  const { readMatchedWorkouts } = await import("../readHealth");
  const ride = session("ride", 0),
    run = session("run", 23, 37);
  queryWorkoutSamples.mockResolvedValueOnce([
    run,
    ride,
    ride,
    session("before", -1),
    session("after", 24),
  ]);
  const sessions = await readMatchedWorkouts(+yesterday);
  expect(sessions.map((s) => s.id)).toEqual(["ride", "run"]);
  expect(sessions[0].watts).toBe(211);
  expect(await readMatchedWorkouts(+yesterday)).toEqual([]);
  queryWorkoutSamples.mockRejectedValueOnce(new Error("Unavailable"));
  await expect(readMatchedWorkouts(+yesterday)).rejects.toThrow();
});

test("resting history takes the last reading before the reference date", async () => {
  const { readRestingHistory } = await import("../readHealth");
  queryQuantitySamples.mockResolvedValueOnce(
    [session("late", 18), session("early", 8), session("outside", 24)].map(
      (s, i) => ({ ...s, quantity: 52 + i }),
    ),
  );
  const rates = await readRestingHistory(+yesterday, +startDate);
  expect([...rates]).toEqual([[+yesterday, 52]]);
  expect(queryQuantitySamples.mock.calls.at(-1)[0]).toBe(
    "HKQuantityTypeIdentifierRestingHeartRate",
  );
});

test("historical navigation reads exactly the selected week of workouts", async () => {
  const { readHealth } = await import("../readHealth");
  const end = +new Date(2025, 2, 31);
  const { rows } = await readHealth(end);
  expect(rows.map((d) => d.date)).toEqual(
    Array.from({ length: 7 }, (_, i) => +new Date(2025, 2, 31 - i)),
  );
  expect(queryWorkoutSamples.mock.calls.at(-1)[0].filter.date).toMatchObject({
    startDate: new Date(2025, 2, 25),
    endDate: new Date(2025, 2, 31, 23, 59, 59, 999),
  });
});
test("annual extension only reads heart samples before the visible week", async () => {
  const { readTrendHistory } = await import("../readHealth");
  const before = queryWorkoutSamples.mock.calls.length;
  const sample = {
    sourceRevision,
    startDate: new Date(2025, 2, 30, 4),
    quantity: 50,
  };
  const end = +new Date(2025, 2, 31);
  queryQuantitySamples
    .mockResolvedValueOnce([sample, { ...sample, startDate: new Date(end) }])
    .mockResolvedValueOnce([{ ...sample, quantity: 55 }]);
  const days = await readTrendHistory(end, 358);
  expect(days).toHaveLength(358);
  expect(days.at(-1)).toMatchObject({
    date: +new Date(2025, 2, 30),
    hrv: 50,
    resting: 55,
    count: 1,
  });
  expect(days[0].hrv).toBeNull();
  expect(queryWorkoutSamples.mock.calls.length).toBe(before);
  expect(+queryQuantitySamples.mock.calls.at(-1)[1].filter.date.endDate).toBe(
    end,
  );
});
