import { shiftDay } from "./dayNavigation";
import { requireOptionalNativeModule } from "expo";
import {
  queryWorkoutSamples,
  queryQuantitySamples,
  WorkoutEventType,
  WorkoutActivityType,
} from "@kingstinct/react-native-healthkit";

import { readZones, zoneRevision } from "./zoneStore";
import {
  estimateIntensity,
  intensityIssue,
  standard,
  swimFallback,
} from "./intensity";
import type { LoadRecord } from "./recentLoad";
import { bpm, heartSeries, timeInZones, selectIntervals } from "./zones";

export const heartRate = "HKQuantityTypeIdentifierHeartRate";
export const cyclingPower = "HKQuantityTypeIdentifierCyclingPower";
type Workout = Awaited<ReturnType<typeof queryWorkoutSamples>>[number];

function activityName(type: WorkoutActivityType) {
  const name = WorkoutActivityType[type];
  if (!name) return "Other workout";
  return (
    name[0].toUpperCase() +
    name
      .slice(1)
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .toLowerCase()
  );
}

type NativeSeries = { read(uuid: string): Promise<[number, number, number][]> };

async function linkedReadings(workout: Workout) {
  const reader = requireOptionalNativeModule<NativeSeries>("WorkoutHeart");
  if (reader) {
    const rows = await reader.read(workout.uuid);
    return rows.map(([start, end, quantity]) => ({
      startDate: new Date(start),
      measuredUntil: end,
      quantity,
    }));
  }

  // Older development clients expose only summary samples. Never interpret a
  // parent sample's duration as continuous HR without a series-aware reader.
  return queryQuantitySamples(heartRate, {
    unit: "count/min",
    limit: -1,
    ascending: true,
    filter: { workout },
  });
}

async function readSeries(workout: Workout) {
  const samples = await linkedReadings(workout);
  const changes = (workout.events ?? []).flatMap(({ type, startDate }) => {
    const paused =
      type === WorkoutEventType.pause || type === WorkoutEventType.motionPaused;
    if (
      !paused &&
      type !== WorkoutEventType.resume &&
      type !== WorkoutEventType.motionResumed
    )
      return [];
    return [{ time: +startDate, paused }];
  });
  const swimming = workout.workoutActivityType === WorkoutActivityType.swimming;
  const series = heartSeries(
    samples,
    +workout.startDate,
    +workout.endDate,
    changes,
    swimming ? swimFallback.gap : standard.gap,
  );
  return {
    ...series,
    ...selectIntervals(
      series.intervals,
      Math.round(workout.duration.quantity),
      swimming,
    ),
  };
}

async function summarize(workout: Workout, powerAvailable: boolean) {
  const cycling = workout.workoutActivityType === WorkoutActivityType.cycling;
  let watts: number | null = null;
  if (cycling && powerAvailable) {
    try {
      const stats = await workout.getStatistic(cyclingPower, "W");
      const average = stats?.averageQuantity?.quantity;
      if (average != null && Number.isFinite(average))
        watts = Math.round(average);
    } catch {
      // Power is optional. Preserve the session if its statistics are unavailable.
    }
  }
  let averageHR = null,
    maximumHR = null;
  try {
    const stats = await workout.getStatistic(heartRate, "count/min");
    averageHR = bpm(stats?.averageQuantity?.quantity);
    maximumHR = bpm(stats?.maximumQuantity?.quantity);
  } catch {
    // Workout metadata and on-demand samples can still be available.
  }
  return {
    id: workout.uuid,
    sport: workout.workoutActivityType,
    averageHR,
    maximumHR,
    readHeartSeries: () => readSeries(workout),
    start: +workout.startDate,
    activity: activityName(workout.workoutActivityType),
    source: workout.sourceRevision.source.name,
    seconds: Math.round(workout.duration.quantity),
    meters: workout.totalDistance?.quantity ?? null,
    cycling,
    watts,
  };
}

export type Session = Awaited<ReturnType<typeof summarize>>;
export async function readWorkouts(
  start: number,
  now: Date,
  powerAvailable: boolean,
) {
  const workouts = await uniqueWorkouts(start, now);
  const sessions = await Promise.all(
    workouts.map((w) => summarize(w, powerAvailable)),
  );
  const days = new Map<number, Session[]>();
  for (const session of sessions.sort((a, b) => a.start - b.start)) {
    const date = new Date(session.start).setHours(0, 0, 0, 0);
    const group = days.get(date) ?? [];
    group.push(session);
    days.set(date, group);
  }
  return days;
}

async function uniqueWorkouts(start: number, now: Date) {
  const samples = await queryWorkoutSamples({
    limit: -1,
    ascending: true,
    filter: { date: { startDate: new Date(start), endDate: now } },
  });
  const unique = new Map<string, Workout>();
  for (const sample of samples) {
    if (+sample.startDate >= start && +sample.startDate <= +now)
      unique.set(sample.uuid, sample);
  }
  return [...unique.values()];
}

export type WorkoutSummaries = Map<
  number,
  { id: string; label: string; activity: string; start: number }[]
>;

// Read only enough metadata for collapsed cards, without querying HR or power.
export async function workoutSummaries(
  start: number,
  end: number,
  signal: AbortSignal,
) {
  const days: WorkoutSummaries = new Map();
  // Native queries run to completion. Stop between local calendar batches.
  for (let from = start; from < end; ) {
    if (signal.aborted) throw new Error("Workout summaries cancelled");
    const until = Math.min(end, shiftDay(from, 90));
    const batch = await uniqueWorkouts(from, new Date(until - 1));
    if (signal.aborted) throw new Error("Workout summaries cancelled");
    from = until;
    for (const w of batch) {
      const date = new Date(w.startDate).setHours(0, 0, 0, 0);
      const group = days.get(date) ?? [];
      const activity = activityName(w.workoutActivityType);
      group.push({
        id: w.uuid,
        start: +w.startDate,
        activity,
        label: activity + " · " + Math.round(w.duration.quantity / 60) + " min",
      });
      days.set(date, group);
    }
  }
  return days;
}

// A refresh creates a new generation. In-flight reads can only populate their old map.
export type MissingIntensity =
  | NonNullable<ReturnType<typeof intensityIssue>>
  | "zones"
  | "settings"
  | "heartRead"
  | "noHR"
  | "cutoff";
type ScoredWorkout = LoadRecord & {
  id: string;
  activity: string;
  issue?: MissingIntensity;
  coverage?: number;
  /** Milliseconds in Z1–Z5 for scored workouts. */
  zones?: number[];
};
let scores = new Map<string, ScoredWorkout>();
export function resetLoadCache() {
  scores = new Map();
}

// Retain only computed summaries in memory, never the linked HR samples.

export async function readLoadRecords(
  start: number,
  end: number,
  signal: AbortSignal,
  dates?: ReadonlySet<number>,
  ids?: ReadonlySet<string>,
) {
  const cache = scores;
  const revision = zoneRevision();
  const all = await uniqueWorkouts(start, new Date(end - 1));
  const workouts = all.filter(
    (w) =>
      (!ids || ids.has(w.uuid)) &&
      (!dates || dates.has(new Date(w.startDate).setHours(0, 0, 0, 0))),
  );
  const profiles = new Map<number, ReturnType<typeof readZones>>();
  async function score(workout: Workout): Promise<ScoredWorkout> {
    const record = {
      id: workout.uuid,
      activity: activityName(workout.workoutActivityType),
      start: +workout.startDate,
      end: +workout.endDate,
    };
    const key = revision + "-" + workout.uuid;
    const cached = cache.get(key);
    if (cached && cached.end <= end) return cached;
    function missing(
      issue: MissingIntensity,
      coverage?: number,
    ): ScoredWorkout {
      return { ...record, points: null, issue, coverage };
    }
    if (record.end > end) return missing("cutoff");
    const sport = workout.workoutActivityType;
    if (!profiles.has(sport)) profiles.set(sport, readZones(sport));
    const limits = await profiles.get(sport)!.catch(() => undefined);
    if (limits === undefined) return missing("settings");
    if (!limits) return missing("zones");
    if (signal.aborted) throw new Error("Load cancelled");
    const series = await readSeries(workout).catch(() => null);
    if (!series) return missing("heartRead");
    if (series.average === null) return missing("noHR");
    const seconds = Math.round(workout.duration.quantity);
    const totals = timeInZones(series.intervals, limits);
    const estimate = estimateIntensity(totals, seconds, series.policy);
    if (!estimate) {
      const issue =
        intensityIssue(totals, seconds, series.policy) ?? "duration";
      return missing(
        issue,
        issue === "coverage"
          ? totals.reduce((a, b) => a + b, 0) / (seconds * 1000)
          : undefined,
      );
    }
    const scored = {
      ...record,
      seconds,
      mean: estimate.mean,
      estimated: estimate.confidence === "Estimated",
      points: estimate.load.points,
      zones: totals,
    };
    if (!signal.aborted) cache.set(key, scored);
    return scored;
  }
  const records: ScoredWorkout[] = [];
  for (let i = 0; i < workouts.length && !signal.aborted; i += 3) {
    records.push(...(await Promise.all(workouts.slice(i, i + 3).map(score))));
  }
  return records;
}
