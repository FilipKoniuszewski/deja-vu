// Feed fictional records into the real HealthKit reader, week matching and ratings.
import { makeEntry, localDay } from "../src/checkin/morning";
import { makeFeedback } from "../src/checkin/workout";
import { shiftDay } from "../src/health/dayNavigation";
import { loadBefore } from "../src/health/recentLoad";
import { readCoverage } from "../src/settings/coverage";
import { similarWeeks } from "../src/training/match";
import {
  trainingSummary,
  workoutObservation,
} from "../src/recall/trainingSummary";
import { outcomes } from "../src/recall/outcomes";
import { dailyTraining, type SavedSearch } from "../src/recall/dailyReport";
import { compareMornings } from "../src/recall/compare";

const reference = +new Date(2026, 2, 30); // Monday after the Warsaw clock change
const date = (ago: number) => shiftDay(reference, -ago);
function run(uuid: string, ago: number, minute = 480) {
  const startDate = new Date(date(ago));
  startDate.setMinutes(minute);
  return {
    uuid,
    startDate,
    endDate: new Date(+startDate + 3600000),
    workoutActivityType: 37,
    duration: { quantity: 3600 },
  };
}
const monday = run("mon", 7);
const base = [run("last-mon", 14), run("last-wed", 12), monday, run("wed", 5)];
let samples = base;
const { mock } = require("bun:test");
mock.module("@kingstinct/react-native-healthkit", () => ({
  WorkoutActivityType: { 37: "running" },
  WorkoutEventType: {},
  queryWorkoutSamples: async () => samples,
  isObjectTypeAvailable: () => false,
  queryQuantitySamples: async () => [],
}));
mock.module("expo-secure-store", () => ({
  getItemAsync: async () => "[100,120,140,160]",
}));
mock.module("expo", () => ({
  requireOptionalNativeModule: () => ({
    async read(id: string) {
      const w = samples.find((s) => s.uuid === id)!;
      return [[+w.startDate, +w.endDate, 110]];
    },
  }),
}));
const { trainingIndex, readLoadRecords, resetLoadCache, workoutSummaries } =
  await import("../src/health/workouts");

async function scenario(name: string, extra?: typeof monday) {
  samples = extra ? [...base, extra] : base;
  resetLoadCache();
  const signal = new AbortController().signal;
  const index = await trainingIndex(date(14), reference, signal);
  const { current, total } = similarWeeks(reference, index.records);
  const records = await readLoadRecords(date(7), reference, signal);
  const ratings = new Map(
    records.map(({ id, end }) => [
      id,
      makeFeedback(
        id === "conflict" ? "Disappointed" : "Satisfied",
        "As expected",
        "",
        null,
        new Date(end),
      ),
    ]),
  );
  const { training } = await readCoverage(reference, signal, {
    morning: async (key) =>
      [7, 5].some((i) => localDay(new Date(date(i))) === key)
        ? makeEntry(
            key,
            { energy: 2, rested: 2, motivation: 3, soreness: 1 },
            "",
            null,
            new Date(key + "T07:00:00"),
          )
        : null,
    workouts: workoutSummaries,
    feedback: async (id) => ratings.get(id) ?? null,
  });
  const day = {
    date: reference,
    hrv: 55,
    minutes: 420,
    count: 4,
    partial: false,
  };
  const matches = [7, 5].map((i) => ({ ...day, date: date(i) }));
  const result = outcomes(matches, [], reference, 1);
  const group = workoutObservation(
    trainingSummary(
      result,
      records.map((r) => ({ ...r, rating: ratings.get(r.id)! })),
    ),
  );
  const entry: SavedSearch = {
    version: "fixture",
    search: {
      result: compareMornings(day, matches),
      history: [],
      rates: undefined,
      scoresToday: undefined,
      priorMornings: new Map(),
      incompleteRanking: false,
      incompleteCheckIns: false,
      loads: undefined,
      refine: async () => null,
    },
    summaries: await workoutSummaries(date(7), reference, signal),
  };
  await dailyTraining(
    entry,
    reference,
    signal,
    undefined,
    async (id) => ratings.get(id) ?? null,
  );
  return {
    name,
    sessions: current.count,
    days: current.active,
    minutes: current.seconds / 60,
    points: loadBefore(reference, records).week.points,
    similarWeeks: total,
    flags: training!.possibleDuplicateGroups,
    paired: training!.paired.sessions,
    rawSatisfied: group
      ? group.satisfaction.Satisfied + "/" + group.total
      : "below minimum",
    dailyRatedGroup: entry.training?.observation?.total ?? "none",
  };
}
console.table([
  await scenario("Original"),
  await scenario("Same UUID", monday),
  await scenario("Another UUID", run("copy", 7)),
  await scenario("Conflicting rating", run("conflict", 7)),
  await scenario("Separate session", run("second", 7, 1020)),
  await scenario("Overlaps by 59 min", run("skew", 7, 481)),
]);
