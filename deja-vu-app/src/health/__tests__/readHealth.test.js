import "../../__tests__/secureStoreMock";
import { expect, mock, test } from "bun:test";
let reader = null;
mock.module("expo", () => ({
  requireOptionalNativeModule: (name) =>
    name === "WorkoutHeart" ? reader : null,
}));
const startDate = new Date();
startDate.setHours(0, 0, 0, 0);
const sourceRevision = {
  source: { name: "AutoSleep", bundleIdentifier: "test.autosleep" },
};
const requestAuthorization = mock(async () => true);
const queryQuantitySamples = mock(async (type, { unit: _unit }) => {
  if (type.endsWith("SDNN")) throw new Error("Unavailable");
  return [{ startDate, sourceRevision, quantity: 52 }];
});
const queryWorkoutSamples = mock(async () => []);
const isObjectTypeAvailable = mock(() => true);
const queryCategorySamples = mock(async () => [
  {
    startDate: new Date(+startDate - 3600000),
    endDate: startDate,
    sourceRevision,
    value: 1,
  },
]);
const sleepAround = ({ startDate }) => ({
  startDate: new Date(+startDate - 3600000),
  endDate: new Date(+startDate + 3600000),
  sourceRevision,
  value: 1,
});
mock.module("@kingstinct/react-native-healthkit", () => ({
  queryWorkoutSamples,
  isObjectTypeAvailable,
  WorkoutTypeIdentifier: "HKWorkoutTypeIdentifier",
  WorkoutEventType: { pause: 1, resume: 2, motionPaused: 5, motionResumed: 6 },
  WorkoutActivityType: {
    swimming: 46,
    46: "swimming",
    cycling: 13,
    13: "cycling",
    37: "running",
  },
  isHealthDataAvailableAsync: async () => true,
  requestAuthorization,
  queryCategorySamples,
  queryQuantitySamples,
}));
test("a failed HRV read preserves sleep and resting HR, with read-only permissions", async () => {
  const { readHealth } = await import("../readHealth");
  requestAuthorization.mockClear();
  queryQuantitySamples.mockClear();
  const result = await readHealth();
  expect(result.failed).toEqual(["HRV"]);
  expect(result.rows).toHaveLength(7);
  expect(result.rows[0]).toMatchObject({ minutes: 60, hrv: null, resting: 52 });
  expect(requestAuthorization.mock.calls[0][0]).toEqual({
    toRead: [
      "HKCategoryTypeIdentifierSleepAnalysis",
      "HKQuantityTypeIdentifierHeartRateVariabilitySDNN",
      "HKQuantityTypeIdentifierRestingHeartRate",
      "HKQuantityTypeIdentifierVO2Max",
      "HKQuantityTypeIdentifierHeartRate",
      "HKWorkoutTypeIdentifier",
      "HKQuantityTypeIdentifierCyclingPower",
    ],
  });
  expect(
    queryQuantitySamples.mock.calls.map(([, options]) => options.unit),
  ).toEqual(["ms", "count/min", "count/min"]);
});

const yesterday = new Date(startDate);
yesterday.setDate(yesterday.getDate() - 1);
function session(uuid, hour, workoutActivityType = 13) {
  const time = new Date(yesterday);
  time.setHours(hour);
  return {
    uuid,
    startDate: time,
    endDate: new Date(+time + 3601000),
    workoutActivityType,
    sourceRevision,
    duration: { quantity: 3601 },
    totalDistance: { quantity: 23456 },
    getStatistic: mock(async (id) =>
      id.endsWith("Power")
        ? { averageQuantity: { quantity: 210.6 } }
        : {
            averageQuantity: { quantity: 143.6 },
            maximumQuantity: { quantity: 179.1 },
          },
    ),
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
  expect(ride.getStatistic).toHaveBeenCalledTimes(2);
  expect(ride.getStatistic).toHaveBeenCalledWith(
    "HKQuantityTypeIdentifierCyclingPower",
    "W",
  );
  expect(run.getStatistic).toHaveBeenCalledTimes(1);
  expect(run.getStatistic).toHaveBeenCalledWith(
    "HKQuantityTypeIdentifierHeartRate",
    "count/min",
  );
  expect(rows[1].workouts[1]).toMatchObject({ averageHR: 144, maximumHR: 179 });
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
  queryCategorySamples.mockResolvedValueOnce([
    sleepAround({ startDate: previous }),
  ]);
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
test("annual extension reads sleep and heart samples before the visible week", async () => {
  const { readTrendHistory } = await import("../readHealth");
  const before = queryWorkoutSamples.mock.calls.length;
  const sample = {
    sourceRevision,
    startDate: new Date(2025, 2, 30, 4),
    quantity: 50,
  };
  const end = +new Date(2025, 2, 31);
  queryCategorySamples.mockResolvedValueOnce([sleepAround(sample)]);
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

test("heart samples are requested on demand for the exact workout even without statistics", async () => {
  const { readHealth } = await import("../readHealth");
  const ride = session("morning", 6),
    run = session("evening", 18, 37);
  run.getStatistic.mockRejectedValueOnce(new Error("Missing HR"));
  run.events = [
    { type: 5, startDate: new Date(+run.startDate + 6000) },
    { type: 6, startDate: new Date(+run.startDate + 14000) },
  ];
  queryWorkoutSamples.mockResolvedValueOnce([ride, run]);
  const before = queryQuantitySamples.mock.calls.length;
  const { rows } = await readHealth();
  expect(
    queryQuantitySamples.mock.calls
      .slice(before)
      .some(([, options]) => options.filter.workout),
  ).toBe(false);
  const workout = rows[1].workouts[1];
  expect(workout).toMatchObject({
    id: "evening",
    averageHR: null,
    maximumHR: null,
  });
  queryQuantitySamples.mockResolvedValueOnce(
    [120, 130, 200, 140, 150].map((quantity, i) => ({
      quantity,
      startDate: new Date(+run.startDate + i * 5000),
    })),
  );
  const series = await workout.readHeartSeries();
  expect(queryQuantitySamples.mock.calls.at(-1)).toEqual([
    "HKQuantityTypeIdentifierHeartRate",
    { unit: "count/min", limit: -1, ascending: true, filter: { workout: run } },
  ]);
  expect(series).toEqual({
    policy: { minimum: 0.8, gap: 30, confidence: "High" },
    average: 135,
    maximum: 150,
    intervals: [
      { rate: 120, milliseconds: 5000 },
      { rate: 140, milliseconds: 5000 },
    ],
  });
  queryQuantitySamples.mockRejectedValueOnce(new Error("Unavailable"));
  await expect(workout.readHeartSeries()).rejects.toThrow();
});

test("every visible date has its own preceding 28 days including across DST", async () => {
  const { readHealth } = await import("../readHealth");
  const readings = Array.from({ length: 35 }, (_, i) => ({
    sourceRevision,
    startDate: new Date(2025, 2, 31 - i, 4),
    quantity: i === 0 ? 100 : 50,
  }));
  queryCategorySamples.mockResolvedValueOnce(readings.map(sleepAround));
  queryQuantitySamples
    .mockResolvedValueOnce(readings)
    .mockResolvedValueOnce(readings);
  const { rows, history } = await readHealth(+new Date(2025, 2, 31));
  expect(history).toHaveLength(35);
  expect(rows).toHaveLength(7);
  expect(rows[0]).toMatchObject({
    hrv: 100,
    resting: 100,
    baseline: { hrv: 50, resting: 50 },
  });
  expect(rows[6].baseline.hrv).toBe(50);
  expect(history[0].date).toBe(+new Date(2025, 2, 31 - 34));
});

test("load history deduplicates workout UUIDs and keeps unscored sports", async () => {
  const { readLoadRecords } = await import("../workouts");
  const { saveZones, subscribeZones } = await import("../zoneStore");
  const changed = mock(() => {});
  const unsubscribe = subscribeZones(changed);
  await saveZones(77, [110, 130, 150, 170]);
  unsubscribe();
  expect(changed).toHaveBeenCalledTimes(1);
  const ride = session("ride", 9, 77),
    other = session("other", 12, 99);
  ride.duration.quantity = 60;
  ride.endDate = new Date(+ride.startDate + 60000);
  queryWorkoutSamples.mockResolvedValueOnce([
    ride,
    ride,
    other,
    session("today", 24),
  ]);
  queryQuantitySamples.mockResolvedValueOnce(
    [0, 30000, 60000].map((offset) => ({
      startDate: new Date(+ride.startDate + offset),
      quantity: 120,
    })),
  );
  const records = await readLoadRecords(
    +yesterday,
    +startDate,
    new AbortController().signal,
  );
  expect(records.map((r) => r.points)).toEqual([2, null]);
  // The scored ride keeps its time in zones for the Overview bar.
  expect(records[0].zones?.map((ms) => ms > 0)).toEqual([
    false,
    true,
    false,
    false,
    false,
  ]);
  expect(records[1].zones).toBeUndefined();
  expect(ride.getStatistic).not.toHaveBeenCalled();
});

test("morning resting HR excludes samples that end after the common cutoff", async () => {
  const { readMorningRates } = await import("../readHealth");
  const at = (h) => new Date(new Date(yesterday).setHours(h));
  queryQuantitySamples.mockResolvedValueOnce(
    [
      [5, 6, 47],
      [7, 10, 52],
      [14, 15, 62],
    ].map(([a, b, quantity]) => ({
      sourceRevision,
      startDate: at(a),
      endDate: at(b),
      quantity,
    })),
  );
  const rates = await readMorningRates(
    +yesterday,
    new Date(new Date(startDate).setHours(8)),
  );
  expect(rates.get(+yesterday)).toBe(47);
});

test("a saved morning check-in contributes only when saved and last edited by the cutoff", async () => {
  const { values } = await import("../../__tests__/secureStoreMock");
  const { localDay } = await import("../../checkin/morning");
  const { checkIns } = await import("../../recall/search");
  const cutoff = new Date(new Date(startDate).setHours(8));
  const keys = [];
  try {
    for (let i = 0; i < 3; i++) {
      const date = new Date(startDate);
      date.setDate(date.getDate() - i);
      const key = "dejavu.morning.v1." + localDay(date);
      keys.push(key);
      const recordedAt = new Date(date.setHours(7)).toISOString();
      const updatedAt = new Date(date.setHours(i === 1 ? 10 : 7)).toISOString();
      values.set(
        key,
        JSON.stringify({
          status: "saved",
          scores: { energy: 3, motivation: 4, rested: 5, soreness: 1 },
          note: "",
          recordedAt,
          updatedAt,
        }),
      );
    }
    const { scores, priorMornings, unreadable } = await checkIns(
      cutoff,
      new AbortController().signal,
    );
    expect(unreadable.size).toBe(0);
    expect(priorMornings.has(+yesterday)).toBe(true);
    expect(priorMornings.size).toBe(2);
    expect(scores.size).toBe(2);
    expect(scores.has(+yesterday)).toBe(false);
  } finally {
    keys.forEach((k) => values.delete(k));
  }
});

test("a failed check-in read retries next visit, while an absent one stays cached", async () => {
  const { values } = await import("../../__tests__/secureStoreMock");
  const { searchMornings } = await import("../../recall/search");
  const { dailySearch } = await import("../../recall/dailyReport");
  const at = (hours) => new Date(2026, 0, 10, hours);
  const day = {
    date: +at(24),
    minutes: 420,
    hrv: 55,
    count: 1,
    partial: false,
    refreshedAt: at(33),
  };
  const today = "dejavu.morning.v1.2026-01-11";
  const prior = "dejavu.morning.v1.2026-01-10";
  const entry = (time) =>
    JSON.stringify({
      status: "saved",
      scores: { energy: 2, motivation: 3, rested: 2, soreness: 3 },
      note: "",
      recordedAt: time.toISOString(),
      updatedAt: time.toISOString(),
    });
  const search = mock(async (...args) => {
    queryCategorySamples.mockResolvedValueOnce([
      { sourceRevision, startDate: at(0), endDate: at(7), value: 1 },
    ]);
    queryQuantitySamples.mockResolvedValueOnce([
      { startDate: at(2), sourceRevision, quantity: 55 },
    ]);
    for (let i = 0; i < 13; i++) queryQuantitySamples.mockResolvedValueOnce([]);
    return searchMornings(...args);
  });
  const visit = () =>
    dailySearch(day, "0", new AbortController().signal, search);
  try {
    values.set(today, entry(at(32)));
    values.set(prior, "unreadable");
    const first = await visit();
    expect(first.search.incompleteCheckIns).toBe(true);
    expect(first.search.incompleteRanking).toBe(true);
    expect(first.search.result.matches[0].score).toBeCloseTo(93.33);
    values.set(prior, entry(at(8)));
    const next = await visit();
    expect(next.search.incompleteCheckIns).toBe(false);
    expect(next.search.incompleteRanking).toBe(false);
    expect(next.search.result.matches[0].score).toBe(100);
    expect(next.search.priorMornings.has(+at(0))).toBe(true);
    expect(first.search.result.matches[0].score).toBeCloseTo(93.33);
    expect(await visit()).toBe(next);
    expect(search).toHaveBeenCalledTimes(2);
  } finally {
    values.delete(today);
    values.delete(prior);
  }
});

test("a broken check-in without a comparable night cannot block three measured pairs", async () => {
  const { values } = await import("../../__tests__/secureStoreMock");
  const { localDay } = await import("../../checkin/morning");
  const { feedbackRevision, morningRevision } =
    await import("../../checkin/store");
  const { zoneRevision } = await import("../zoneStore");
  const { shiftDay } = await import("../dayNavigation");
  const { searchMornings } = await import("../../recall/search");
  const { dailySearch } = await import("../../recall/dailyReport");
  const { dailySnapshot } = await import("../../recall/dailySnapshot");
  const day = {
    date: +startDate,
    hrv: 55,
    minutes: 420,
    count: 1,
    partial: false,
    refreshedAt: new Date(new Date(startDate).setHours(9)),
  };
  const key = (ago) =>
    "dejavu.morning.v1." + localDay(new Date(shiftDay(day.date, -ago)));
  const previous = new Map(values);
  const signal = new AbortController().signal;
  const dates = [1, 2, 3, 4, 5, 6].map((ago) => shiftDay(day.date, -ago));
  try {
    const time = new Date(new Date(startDate).setHours(8)).toISOString();
    values.set(
      key(0),
      JSON.stringify({
        status: "saved",
        recordedAt: time,
        updatedAt: time,
        note: "",
        scores: { energy: 2, motivation: 3, rested: 2, soreness: 3 },
      }),
    );
    values.set(key(300), "unreadable");
    queryCategorySamples.mockResolvedValueOnce(
      dates.map((date) => ({
        sourceRevision,
        startDate: new Date(date),
        endDate: new Date(date + 7 * 3600000),
        value: 1,
      })),
    );
    queryQuantitySamples.mockResolvedValueOnce(
      dates.map((date, i) => ({
        startDate: new Date(date + 3600000),
        sourceRevision,
        quantity: i % 2 ? 55 : 80,
      })),
    );
    for (let i = 0; i < 13; i++) queryQuantitySamples.mockResolvedValueOnce([]);
    const entry = await dailySearch(
      day,
      morningRevision() + "-" + zoneRevision(),
      signal,
      searchMornings,
    );
    entry.summaries = new Map();
    const result = entry.search.result;
    expect(result.matches).toHaveLength(3);
    expect(entry.search.incompleteCheckIns).toBe(true);
    const snapshot = await dailySnapshot(
      { entry, day, result, feedback: feedbackRevision(), week: null },
      { reports: true, notes: true },
      signal,
    );
    expect(snapshot?.context.nextMorning.hrv.coverage.total).toBe(3);
  } finally {
    values.clear();
    for (const [k, v] of previous) values.set(k, v);
  }
});

test("initial morning ranking and collapsed summaries never read individual workout HR", async () => {
  const { searchMornings } = await import("../../recall/search");
  const { workoutSummaries } = await import("../workouts");
  const before = queryWorkoutSamples.mock.calls.length;
  const index = queryQuantitySamples.mock.calls.length;
  for (let i = 0; i < 14; i++) queryQuantitySamples.mockResolvedValueOnce([]);
  const reference = {
    date: +startDate,
    hrv: 55,
    count: 1,
    partial: false,
    minutes: 420,
    refreshedAt: new Date(+startDate + 9 * 3600000),
  };
  const { refine } = await searchMornings(
    reference,
    new AbortController().signal,
  );
  expect(queryWorkoutSamples.mock.calls.length).toBe(before);
  const ride = session("summary", 7);
  queryWorkoutSamples.mockResolvedValueOnce([
    ride,
    ride,
    session("summary-run", 10, 37),
  ]);
  const summaries = await workoutSummaries(
    +yesterday,
    +startDate,
    new AbortController().signal,
  );
  expect(summaries.get(+yesterday)).toEqual([
    {
      id: "summary",
      seconds: 3601,
      start: +ride.startDate,
      end: +ride.endDate,
      activity: "Cycling",
      label: "Cycling · 60 min",
    },
    {
      id: "summary-run",
      seconds: 3601,
      start: +session("summary-run", 10, 37).startDate,
      end: +session("summary-run", 10, 37).endDate,
      activity: "Running",
      label: "Running · 60 min",
    },
  ]);
  expect(ride.getStatistic).not.toHaveBeenCalled();
  expect(
    queryQuantitySamples.mock.calls
      .slice(index)
      .some(([type]) => type === "HKQuantityTypeIdentifierHeartRate"),
  ).toBe(false);
  const controller = new AbortController();
  controller.abort();
  expect(await refine(controller.signal)).toBeNull();
  expect(queryWorkoutSamples.mock.calls.length).toBe(before + 1);
});

test("repeat load searches reuse scores until zones change or data refreshes", async () => {
  const { readLoadRecords, resetLoadCache } = await import("../workouts");
  const { saveZones } = await import("../zoneStore");
  const ride = session("cache", 10, 78);
  ride.duration.quantity = 60;
  ride.endDate = new Date(+ride.startDate + 60000);
  const read = async () => {
    queryWorkoutSamples.mockResolvedValueOnce([ride]);
    const records = await readLoadRecords(
      +yesterday,
      +startDate,
      new AbortController().signal,
    );
    return records[0].points;
  };
  const samples = [0, 30000, 60000].map((offset) => ({
    startDate: new Date(+ride.startDate + offset),
    quantity: 120,
  }));
  await saveZones(78, [110, 130, 150, 170]);
  queryQuantitySamples.mockResolvedValueOnce(samples);
  expect(await read()).toBe(2);
  const calls = queryQuantitySamples.mock.calls.length;
  expect(await read()).toBe(2);
  expect(queryQuantitySamples.mock.calls.length).toBe(calls);
  await saveZones(78, [125, 135, 150, 170]);
  queryQuantitySamples.mockResolvedValueOnce(samples);
  expect(await read()).toBe(1);
  resetLoadCache();
  queryQuantitySamples.mockResolvedValueOnce([]);
  expect(await read()).toBeNull();
});

test("training outcomes read only matched sessions and use only current saved ratings", async () => {
  const { readTrainingOutcomes } =
    await import("../../recall/readTrainingOutcomes");
  const { writeFeedback } = await import("../../checkin/store");
  const { makeFeedback } = await import("../../checkin/workout");
  const { saveZones } = await import("../zoneStore");
  await saveZones(79, [110, 130, 150, 170]);
  await writeFeedback(
    "rated",
    makeFeedback(
      "Satisfied",
      "As expected",
      "private",
      null,
      new Date(+startDate - 1),
    ),
  );
  await writeFeedback("skipped", { status: "skipped" });
  const ride = session("rated", 9, 79);
  ride.duration.quantity = 60;
  ride.endDate = new Date(+ride.startDate + 60000);
  const other = session("other", -16, 79);
  const earlier = new Date(yesterday);
  earlier.setDate(earlier.getDate() - 2);
  queryWorkoutSamples.mockResolvedValueOnce([
    other,
    ride,
    ride,
    session("skipped", 13, 80),
  ]);
  const count = queryQuantitySamples.mock.calls.length;
  queryQuantitySamples.mockResolvedValueOnce(
    [0, 30000, 60000].map((offset) => ({
      startDate: new Date(+ride.startDate + offset),
      quantity: 120,
    })),
  );
  const rows = await readTrainingOutcomes(
    [{ date: +earlier }, { date: +yesterday }],
    +startDate,
    new AbortController().signal,
  );
  expect(queryQuantitySamples.mock.calls.length - count).toBe(1);
  expect(rows).toHaveLength(2);
  expect(rows[0].mean).toBe(2);
  expect(rows[0].points).toBe(2);
  expect(rows[0].rating).toEqual({
    satisfaction: "Satisfied",
    difficulty: "As expected",
  });
  expect(rows[1].rating).toBeNull();
});

test("Explore hides unfinished workouts and applies the reference cutoff to both ratings and notes", async () => {
  const { readTrainingOutcomes } =
    await import("../../recall/readTrainingOutcomes");
  const { makeFeedback } = await import("../../checkin/workout");
  const iso = (ms) => new Date(ms).toISOString();
  const valid = session("valid", 8, 500);
  const end = +valid.endDate;
  const feedback = makeFeedback(
    "Satisfied",
    "As expected",
    "example",
    null,
    valid.endDate,
  );
  const edits = {
    valid: { updatedAt: iso(+startDate - 1) },
    early: { recordedAt: iso(end - 1) },
    reversed: { recordedAt: iso(end + 1) },
    invalid: { updatedAt: "invalid" },
    cutoff: { updatedAt: iso(+startDate) },
    later: { updatedAt: iso(+startDate + 1) },
  };
  const read = mock(async (id) => ({ ...feedback, ...edits[id] }));
  queryWorkoutSamples.mockResolvedValueOnce([
    ...Object.keys(edits).map((id) => session(id, 8, 500)),
    session("unfinished", 23, 500),
  ]);
  const rows = await readTrainingOutcomes(
    [{ date: +yesterday }],
    +startDate,
    new AbortController().signal,
    read,
  );
  expect(rows.map((row) => row.id)).toEqual(Object.keys(edits));
  expect(read.mock.calls).toHaveLength(rows.length);
  expect(rows[0].note).toBe("example");
  expect(rows[0].rating?.satisfaction).toBe("Satisfied");
  for (const row of rows.slice(1)) {
    expect(row.rating).toBeNull();
    expect(row.note).toBeUndefined();
  }
});

test("workout diagnostics distinguish missing zones, read failures, sample gaps and insufficient coverage", async () => {
  const { readLoadRecords } = await import("../workouts");
  const { saveZones } = await import("../zoneStore");
  await saveZones(81, [110, 130, 150, 170]);
  const workouts = Array.from({ length: 8 }, (_, i) => {
    const w = session("issue-" + i, 8 + i, i === 0 ? 82 : 81);
    w.duration.quantity = 60;
    w.endDate = new Date(+w.startDate + 60000);
    return w;
  });
  const readings = (i, ...offsets) =>
    offsets.map((s) => ({
      startDate: new Date(+workouts[i].startDate + s * 1000),
      quantity: 120,
    }));
  workouts[5].duration.quantity = 40;
  workouts[7].endDate = new Date(+startDate + 1000);
  queryWorkoutSamples.mockResolvedValueOnce(workouts);
  queryQuantitySamples
    .mockResolvedValueOnce([])
    .mockRejectedValueOnce(new Error("locked"))
    .mockResolvedValueOnce(readings(3, 0, 45))
    .mockResolvedValueOnce(readings(4, 0, 30))
    .mockResolvedValueOnce(readings(5, 0, 30, 60))
    .mockResolvedValueOnce(readings(6, 0, 24, 48));
  const rows = await readLoadRecords(
    +yesterday,
    +startDate,
    new AbortController().signal,
  );
  expect(rows.map((r) => r.issue)).toEqual([
    "zones",
    "noHR",
    "heartRead",
    "intervals",
    "coverage",
    "duration",
    undefined,
    "cutoff",
  ]);
  expect(rows[4].coverage).toBe(0.5);
  expect(rows[6].mean).toBe(2);
});

test("only swimming can recover a 90-second gap at exactly 50% coverage, including in outcomes", async () => {
  const { readTrainingOutcomes } =
    await import("../../recall/readTrainingOutcomes");
  const { saveZones } = await import("../zoneStore");
  await saveZones(46, [110, 130, 150, 170]);
  await saveZones(35, [110, 130, 150, 170]);
  const swim = session("swim-sparse", 9, 46),
    rowing = session("rowing-sparse", 11, 35);
  for (const workout of [swim, rowing]) {
    workout.duration.quantity = 180;
    workout.endDate = new Date(+workout.startDate + 180000);
    queryQuantitySamples.mockResolvedValueOnce(
      [0, 90000].map((offset) => ({
        startDate: new Date(+workout.startDate + offset),
        quantity: 140,
      })),
    );
  }
  queryWorkoutSamples.mockResolvedValueOnce([swim, rowing]);
  const rows = await readTrainingOutcomes(
    [{ date: +yesterday }],
    +startDate,
    new AbortController().signal,
  );
  expect(rows[0]).toMatchObject({
    activity: "Swimming",
    mean: 3,
    estimated: true,
  });
  expect(rows[1].issue).toBe("intervals");
});

test("native HR detail and load use the same workout UUID and never add parent samples", async () => {
  const { readLoadRecords, readWorkouts } = await import("../workouts");
  const { saveZones } = await import("../zoneStore");
  await saveZones(83, [110, 130, 150, 170]);
  const workout = session("series-activity", 7, 83);
  const from = +workout.startDate;
  workout.duration.quantity = 120;
  workout.endDate = new Date(from + 120000);
  const read = mock(async () => [
    [from, from + 70000, 125],
    [from + 70000, from + 120000, 140],
  ]);
  reader = { read };
  const before = queryQuantitySamples.mock.calls.length;
  try {
    queryWorkoutSamples
      .mockResolvedValueOnce([workout])
      .mockResolvedValueOnce([workout]);
    const days = await readWorkouts(+yesterday, startDate, false);
    const detail = await days.get(+yesterday)[0].readHeartSeries();
    expect(detail.intervals.map((i) => i.milliseconds)).toEqual([70000, 50000]);
    const [record] = await readLoadRecords(
      +yesterday,
      +startDate,
      new AbortController().signal,
    );
    expect(record.estimated).toBe(false);
    expect(record.points).toBeCloseTo((70 * 2 + 50 * 3) / 60);
    expect(read.mock.calls).toEqual([[workout.uuid], [workout.uuid]]);
    expect(queryQuantitySamples.mock.calls.length).toBe(before);
  } finally {
    reader = null;
  }
});
test("failed native series expansion cannot become a workout average masquerading as a reading", async () => {
  const { readLoadRecords } = await import("../workouts");
  const { saveZones } = await import("../zoneStore");
  await saveZones(84, [110, 130, 150, 170]);
  queryWorkoutSamples.mockResolvedValueOnce([session("broken-series", 10, 84)]);
  reader = {
    read: async () => {
      throw new Error("Missing series");
    },
  };
  try {
    const [record] = await readLoadRecords(
      +yesterday,
      +startDate,
      new AbortController().signal,
    );
    expect(record).toMatchObject({ points: null, issue: "heartRead" });
  } finally {
    reader = null;
  }
});

test("Daily, Trends and Recall agree on overnight HRV across midnight and a wake gap", async () => {
  const { readHealth, readEarlierMornings, readTrendHistory } =
    await import("../readHealth");
  const at = (h) => new Date(2025, 0, 15, h);
  const segments = [
    [-2, 2],
    [3, 8],
  ].map(([from, to]) => ({
    sourceRevision,
    startDate: at(from),
    endDate: at(to),
    value: 1,
  }));
  const readings = [
    [-1, 120],
    [2, 190],
    [7, 160],
    [8, 100],
  ].map(([h, quantity]) => ({ sourceRevision, startDate: at(h), quantity }));
  for (let i = 0; i < 3; i++)
    queryCategorySamples.mockResolvedValueOnce(segments);
  queryQuantitySamples
    .mockResolvedValueOnce(readings)
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([{ sourceRevision, startDate: at(7), quantity: 47 }])
    .mockResolvedValueOnce(readings)
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce(readings);
  const daily = (await readHealth(+at(0))).rows[0];
  const [trend] = await readTrendHistory(+at(24), 1);
  const [match] = await readEarlierMornings(+at(24), 1, at(9));
  for (const row of [daily, trend, match])
    expect(row).toMatchObject({ hrv: 140, count: 2, minutes: 540 });
  expect(daily).toMatchObject({ sleeping: 47, resting: null });
  expect(
    queryQuantitySamples.mock.calls.at(-1)[1].filter.date.startDate,
  ).toEqual(at(-6));
});

test("yesterday's AutoSleep nap cannot replace the Apple night or its HRV", async () => {
  const { readEarlierMornings } = await import("../readHealth");
  const at = (h) => new Date(2026, 0, 1, h);
  const watch = {
    source: { bundleIdentifier: "com.apple.health", name: "Watch" },
  };
  queryCategorySamples.mockResolvedValueOnce([
    { sourceRevision, startDate: at(-5), endDate: at(-4), value: 1 },
    { sourceRevision: watch, startDate: at(-1), endDate: at(7), value: 1 },
  ]);
  queryQuantitySamples.mockResolvedValueOnce(
    [
      [-5, 180],
      [-1, 60],
      [1, 62],
      [3, 64],
      [5, 66],
    ].map(([h, quantity]) => ({
      sourceRevision: watch,
      startDate: at(h),
      quantity,
    })),
  );
  const [night] = await readEarlierMornings(+at(24), 1, at(9));
  expect(night).toMatchObject({
    source: "Watch",
    minutes: 480,
    count: 4,
    hrv: 63,
  });
});

test("cardio fitness keeps the latest valid daily estimate without filling gaps", async () => {
  const { readCardioFitness } = await import("../readHealth");
  const at = (h) => new Date(2026, 0, 1, h);
  queryQuantitySamples.mockResolvedValueOnce(
    [
      [15, 61.24],
      [10, 60],
      [18, NaN],
      [19, 0],
      [-1, 62],
      [48, 64],
    ].map(([h, quantity]) => ({ startDate: at(h), quantity })),
  );
  expect(await readCardioFitness(+at(0), +at(48))).toEqual(
    new Map([[+at(0), 61.24]]),
  );
  expect(queryQuantitySamples.mock.calls.at(-1)).toMatchObject([
    "HKQuantityTypeIdentifierVO2Max",
    { unit: "ml/(kg*min)" },
  ]);
});

test("batch sleeping HR uses overnight samples and omits wake gaps and sparse nights", async () => {
  const { readSleepingRates } = await import("../readHealth");
  const at = (h) => +new Date(2026, 0, 10, h);
  const nights = [0, 24].map((h) => ({
    date: at(h),
    intervals: [
      { start: at(h - 2), end: at(h + 2) },
      { start: at(h + 3), end: at(h + 8) },
    ],
  }));
  queryQuantitySamples.mockResolvedValueOnce(
    [
      [-1, 46],
      [1, 48],
      [2, 100],
      [7, 50],
      [8, 89],
      [24, 57],
      [25, 61],
    ].map(([h, quantity]) => ({
      sourceRevision,
      startDate: new Date(at(h)),
      quantity,
    })),
  );
  const controller = new AbortController();
  const before = queryQuantitySamples.mock.calls.length;
  expect(await readSleepingRates(nights, controller.signal)).toEqual(
    new Map([[at(0), 48]]),
  );
  expect(queryQuantitySamples.mock.calls.at(-1)[1].filter.OR).toHaveLength(2);
  controller.abort();
  await readSleepingRates(nights, controller.signal);
  expect(queryQuantitySamples.mock.calls.length - before).toBe(1);
});

test("refining with sleeping HR alone skips workout reads and ignores sparse reference nights", async () => {
  const { searchMornings } = await import("../../recall/search");
  const at = (h) => new Date(2026, 0, 10, h);
  const signal = new AbortController().signal;
  const before = queryWorkoutSamples.mock.calls.length;
  for (const sleepingCount of [2, 3]) {
    queryCategorySamples.mockResolvedValueOnce([
      { sourceRevision, startDate: at(0), endDate: at(7), value: 1 },
    ]);
    queryQuantitySamples
      .mockResolvedValueOnce([
        { startDate: at(2), sourceRevision, quantity: 55 },
      ])
      .mockResolvedValueOnce([]);
    for (let i = 1; i < 13; i++) queryQuantitySamples.mockResolvedValueOnce([]);
    const { result, refine } = await searchMornings(
      {
        date: +at(24),
        minutes: 420,
        hrv: 55,
        count: 1,
        partial: false,
        sleeping: 50,
        sleepingCount,
        refreshedAt: at(33),
      },
      signal,
    );
    expect(result.matches[0].sleepingDelta).toBeNull();
    if (sleepingCount === 3)
      queryQuantitySamples.mockResolvedValueOnce(
        [1, 2, 3].map((h) => ({
          startDate: at(h),
          sourceRevision,
          quantity: 52,
        })),
      );
    const next = await refine(signal, false);
    if (sleepingCount === 2) expect(next).toBeNull();
    else expect(next.matches[0].sleepingDelta).toBe(2);
  }
  expect(queryWorkoutSamples.mock.calls.length).toBe(before);
});

test("daily load skips extra HealthKit reads for incomplete or empty days", async () => {
  const { readDailyLoads } = await import("../../recall/readTrainingOutcomes");
  const before = queryWorkoutSamples.mock.calls.length;
  const loads = await readDailyLoads(
    [{ date: +yesterday }, { date: +startDate }],
    [
      {
        id: "unscored",
        start: +yesterday,
        end: +yesterday + 60000,
        points: null,
      },
    ],
    new AbortController().signal,
  );
  expect(loads.get(+yesterday).name).toBe("Incomplete");
  expect(loads.get(+startDate).name).toBe("No workouts found");
  expect(queryWorkoutSamples.mock.calls.length).toBe(before);
});

test("daily load reuses matched days within another baseline and cancels before reads", async () => {
  const { readDailyLoads } = await import("../../recall/readTrainingOutcomes");
  const dates = Array.from({ length: 13 }, (_, i) => +new Date(2026, 3, i + 1));
  const matches = dates.map((date) => ({ date }));
  const sessions = dates.map((start, i) => ({
    id: String(i),
    start,
    end: start + 60000,
    points: i === 12 ? 200 : 100,
  }));
  const before = queryWorkoutSamples.mock.calls.length;
  const controller = new AbortController();
  queryWorkoutSamples.mockResolvedValueOnce([]);
  const loads = await readDailyLoads(matches, sessions, controller.signal);
  expect(loads.get(dates[12]).name).toBe("High load");
  expect(
    queryWorkoutSamples.mock.calls.at(-1)[0].filter.date.startDate,
  ).toEqual(new Date(2026, 3, 1 - 42));
  controller.abort();
  await expect(
    readDailyLoads(matches, sessions, controller.signal),
  ).rejects.toThrow();
  expect(queryWorkoutSamples.mock.calls.length).toBe(before + 1);
});

test("cancelling summary metadata stops before the next date range", async () => {
  const { workoutSummaries } = await import("../workouts");
  const controller = new AbortController();
  const before = queryWorkoutSamples.mock.calls.length;
  queryWorkoutSamples.mockImplementationOnce(async () => {
    controller.abort();
    return [];
  });
  await expect(
    workoutSummaries(
      +new Date(2025, 0, 1),
      +new Date(2026, 0, 1),
      controller.signal,
    ),
  ).rejects.toThrow("cancelled");
  expect(queryWorkoutSamples.mock.calls.length - before).toBe(1);
});

test("later check-ins can extend ratings through local noon without moving HealthKit", async () => {
  const { morningCutoffs } = await import("../../recall/search");
  const at = (hour, minute = 0) => new Date(2026, 2, 29, hour, minute);
  expect(morningCutoffs(+at(0), at(7), at(10, 30))).toEqual({
    health: at(7),
    ratings: at(10, 30),
  });
  expect(morningCutoffs(+at(0), at(7), at(14))).toEqual({
    health: at(7),
    ratings: at(12),
  });
  expect(morningCutoffs(+at(0), at(15), at(9))).toEqual({
    health: at(12),
    ratings: at(12),
  });
});

test("feedback reads run in bounded batches and stop after cancellation", async () => {
  const { readTrainingOutcomes } =
    await import("../../recall/readTrainingOutcomes");
  const workouts = Array.from({ length: 17 }, (_, i) =>
    session("batch-" + i, i, 500),
  );
  queryWorkoutSamples.mockResolvedValueOnce(workouts);
  const controller = new AbortController();
  let calls = 0;
  let active = 0,
    peak = 0;
  const read = async () => {
    calls++;
    peak = Math.max(peak, ++active);
    await Promise.resolve();
    active--;
    controller.abort();
    return null;
  };
  const rows = await readTrainingOutcomes(
    [{ date: +yesterday }],
    +startDate,
    controller.signal,
    read,
  );
  expect(calls).toBe(8);
  expect(peak).toBe(8);
  expect(rows).toEqual([]);
});

test("Daily restricts intensity scoring to rated UUIDs even on a multi-session day", async () => {
  const { readLoadRecords } = await import("../workouts");
  queryWorkoutSamples.mockResolvedValueOnce([
    session("rated", 7, 500),
    session("unrated", 9, 500),
  ]);
  const rows = await readLoadRecords(
    +yesterday,
    +startDate,
    new AbortController().signal,
    new Set([+yesterday]),
    new Set(["rated"]),
  );
  expect(rows.map((row) => row.id)).toEqual(["rated"]);
});

test("an optional load read failure lets Daily settle and retries without next-day pairs", async () => {
  const { dailyRecoveryLoads, dailyPreview } =
    await import("../../recall/dailyReport");
  const { shiftDay } = await import("../dayNavigation");
  const matches = [2, 4, 6].map((ago) => ({
    date: shiftDay(+startDate, -ago),
  }));
  const workouts = matches.map(({ date }, i) => ({
    ...session("optional-" + i, 7, 500),
    startDate: new Date(date + 7 * 3600000),
    endDate: new Date(date + 8 * 3600000),
  }));
  const entry = {
    search: { result: { matches }, history: [] },
    summaries: new Map(
      matches.map(({ date }, i) => [date, [{ id: workouts[i].uuid }]]),
    ),
  };
  const load = () =>
    dailyRecoveryLoads(entry, +startDate, new AbortController().signal);
  queryWorkoutSamples.mockRejectedValueOnce(new Error("Unavailable"));
  await load();
  expect(entry.loads).toBeUndefined();
  expect(dailyPreview(entry, +startDate).workoutSummary).toContain(
    "3 workouts",
  );
  queryWorkoutSamples.mockResolvedValueOnce(workouts);
  await load();
  expect(entry.loads.values.size).toBe(0);
});

test("Daily rejects a changed session list before loading six weeks of baselines", async () => {
  const { readRecoveryLoads } =
    await import("../../recall/readTrainingOutcomes");
  const before = queryWorkoutSamples.mock.calls.length;
  const dates = new Set([+yesterday]);
  const summaries = new Map([
    [+yesterday, [{ id: "first" }, { id: "second" }]],
  ]);
  queryWorkoutSamples.mockResolvedValueOnce([session("first", 7, 500)]);
  await expect(
    readRecoveryLoads(dates, new AbortController().signal, summaries, 1),
  ).rejects.toThrow("history changed");
  expect(queryWorkoutSamples.mock.calls.length - before).toBe(1);
});

test("Daily skips baseline reads when too few workouts can be scored", async () => {
  const { readRecoveryLoads } =
    await import("../../recall/readTrainingOutcomes");
  const before = queryWorkoutSamples.mock.calls.length;
  const dates = new Set([+yesterday]);
  const summaries = new Map([[+yesterday, [{ id: "missing-zones" }]]]);
  queryWorkoutSamples.mockResolvedValueOnce([session("missing-zones", 7, 500)]);
  const result = await readRecoveryLoads(
    dates,
    new AbortController().signal,
    summaries,
    1,
  );
  expect(result.size).toBe(0);
  expect(queryWorkoutSamples.mock.calls.length - before).toBe(1);
});

test("historical sleep reaching the local cutoff is partial even in the middle of a batch across DST", async () => {
  const { readEarlierMornings } = await import("../readHealth");
  const at = (d, h) => new Date(2026, 2, 28 + d, h);
  queryCategorySamples.mockResolvedValueOnce(
    [0, 1, 2].map((d) => ({
      sourceRevision,
      value: 1,
      startDate: at(d, 0),
      endDate: at(d, d === 1 ? 8 : 6),
    })),
  );
  queryQuantitySamples.mockResolvedValueOnce(
    [0, 1, 2].map((d) => ({
      sourceRevision,
      startDate: at(d, 4),
      quantity: 80,
    })),
  );
  const history = await readEarlierMornings(+at(3, 0), 3, at(3, 7));
  expect(history.map((d) => d.partial)).toEqual([false, true, false]);
  expect(history[1].minutes).toBe(360);
});

test("the same workout IDs cannot silently swap local dates between metadata and load queries", async () => {
  const { readRecoveryLoads } =
    await import("../../recall/readTrainingOutcomes");
  const { shiftDay } = await import("../dayNavigation");
  const earlier = shiftDay(+yesterday, -1);
  const first = session("one", 7, 500);
  const second = {
    ...session("two", 8, 500),
    startDate: new Date(earlier + 8 * 3600000),
    endDate: new Date(earlier + 9 * 3600000),
  };
  queryWorkoutSamples.mockResolvedValueOnce([first, second]);
  const summaries = new Map([
    [earlier, [{ id: "one" }]],
    [+yesterday, [{ id: "two" }]],
  ]);
  await expect(
    readRecoveryLoads(
      new Set(summaries.keys()),
      new AbortController().signal,
      summaries,
      1,
    ),
  ).rejects.toThrow("history changed");
});

test("training history deduplicates workout IDs and reads summary statistics only on demand", async () => {
  const { trainingIndex } = await import("../workouts");
  const ride = session("history-ride", 8);
  const next = session("next", 24);
  queryWorkoutSamples.mockResolvedValueOnce([ride, ride, next]);
  const index = await trainingIndex(
    +yesterday,
    +startDate,
    new AbortController().signal,
  );
  expect(index.records.map((w) => w.id)).toEqual(["history-ride"]);
  expect(ride.getStatistic).not.toHaveBeenCalled();
  expect(await index.power(ride.uuid)).toBe(211);
  expect(await index.averageHR(ride.uuid)).toBe(144);
  expect(await index.averageHR(ride.uuid)).toBe(144);
  expect(ride.getStatistic).toHaveBeenCalledTimes(2);
});

test("workout comparisons show both eligible check-ins across DST without notes or later edits", async () => {
  const { workoutContext } = await import("../../training/readTraining");
  const { morningRatings } = await import("../../training/morningRatings");
  const { createMorningStore } = await import("../../checkin/store");
  const { localDay, makeEntry } = await import("../../checkin/morning");
  const { writeMorning } = createMorningStore();
  const at = (offset, hour) => new Date(2026, 2, 28 + offset, hour);
  const day = (offset) => localDay(at(offset, 0));
  const workout = { id: "fictional-ride", start: +at(0, 10), end: +at(0, 11) };
  const read = (offset) =>
    workoutContext(workout, +at(offset, 0), new AbortController().signal);
  const before = { energy: 5, soreness: 1, motivation: 4, rested: 3 };
  const after = { energy: 2, soreness: 5, motivation: 3, rested: 1 };
  try {
    await writeMorning(
      day(0),
      makeEntry(day(0), before, "Private", null, at(0, 7)),
    );
    const next = makeEntry(day(1), after, "", null, at(1, 7));
    await writeMorning(day(1), next);
    expect((await read(1)).after).toBeUndefined();
    const result = await read(2);
    expect(result.before.scores).toEqual(before);
    expect(result.before).not.toHaveProperty("note");
    expect(morningRatings(result.after.scores).replaceAll("\u00a0", " ")).toBe(
      "Energy 2/5 · Soreness 5/5 · Motivation 3/5 · Rested 1/5",
    );
    await writeMorning(day(1), makeEntry(day(1), after, "", next, at(1, 13)));
    expect(morningRatings((await read(2)).after.scores)).toBeNull();
  } finally {
    await writeMorning(day(0), null);
    await writeMorning(day(1), null);
  }
});

test("similar workouts require feedback from completion until the start of the selected date", async () => {
  const { workoutContext } = await import("../../training/readTraining");
  const { makeFeedback } = await import("../../checkin/workout");
  const { values } = await import("../../__tests__/secureStoreMock");
  const workout = {
    id: "ride-cutoff",
    start: +new Date(2026, 2, 28, 10),
    end: +new Date(2026, 2, 28, 11),
  };
  const cutoff = +new Date(2026, 2, 29);
  const key = "dejavu.workout.v1." + workout.id;
  const rating = (time, prior = null) =>
    makeFeedback(
      "Satisfied",
      "As expected",
      "Fictional",
      prior,
      new Date(time),
    );
  const read = async (value) => {
    values.set(key, JSON.stringify(value));
    return (await workoutContext(workout, cutoff, new AbortController().signal))
      .feedback;
  };
  try {
    const valid = rating(workout.end);
    expect(await read(valid)).toEqual(valid);
    const last = rating(cutoff - 1, valid);
    expect(await read(last)).toEqual(last);
    expect(await read(rating(cutoff, valid))).toBeNull();
    expect(await read(rating(workout.end, rating(workout.end - 1)))).toBeNull();
  } finally {
    values.delete(key);
  }
});
