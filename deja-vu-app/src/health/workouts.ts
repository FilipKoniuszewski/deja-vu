import {
  queryWorkoutSamples,
  queryQuantitySamples,
  WorkoutEventType,
  WorkoutActivityType,
} from "@kingstinct/react-native-healthkit";

import { readZones } from "./zoneStore";
import { estimateIntensity } from "./intensity";
import type { LoadRecord } from "./recentLoad";
import { bpm, heartSeries, timeInZones } from "./zones";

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

async function readSeries(workout: Workout) {
  const samples = await queryQuantitySamples(heartRate, {
    unit: "count/min",
    limit: -1,
    ascending: true,
    filter: { workout },
  });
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
  return heartSeries(samples, +workout.startDate, +workout.endDate, changes);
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

// Share one history read across all seven pages. Retain scores, not raw samples.
export async function readLoadRecords(
  start: number,
  end: number,
  signal: AbortSignal,
) {
  const workouts = await uniqueWorkouts(start, new Date(end - 1));
  const profiles = new Map<number, ReturnType<typeof readZones>>();
  async function score(workout: Workout): Promise<LoadRecord> {
    const record = { start: +workout.startDate, end: +workout.endDate };
    try {
      const sport = workout.workoutActivityType;
      if (!profiles.has(sport)) profiles.set(sport, readZones(sport));
      const limits = await profiles.get(sport);
      if (limits && !signal.aborted && record.end <= end) {
        const { intervals } = await readSeries(workout);
        const estimate = estimateIntensity(
          timeInZones(intervals, limits),
          Math.round(workout.duration.quantity),
        );
        return { ...record, points: estimate?.load.points ?? null };
      }
    } catch {
      // One unavailable profile or HR series leaves other workouts usable.
    }
    return { ...record, points: null };
  }
  const records: LoadRecord[] = [];
  for (let i = 0; i < workouts.length && !signal.aborted; i += 3) {
    records.push(...(await Promise.all(workouts.slice(i, i + 3).map(score))));
  }
  return records;
}
