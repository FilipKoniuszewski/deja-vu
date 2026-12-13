import {
  queryWorkoutSamples,
  WorkoutActivityType,
} from "@kingstinct/react-native-healthkit";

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
  return {
    id: workout.uuid,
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
  const sessions = await Promise.all(
    [...unique.values()].map((w) => summarize(w, powerAvailable)),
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
