// Storybook replacement for HealthKit. It answers the app's queries from the
// fictional history, so pages run the real reading and matching code.
// Plain JavaScript: the mock is served in place of the package's .js entry.
import {
  ids,
  quantitySamples,
  sleepSamples,
  workouts,
} from "@fictional-health";

export * from "@kingstinct/react-native-healthkit/types";

/** Date ranges from a date filter or an OR of date filters. */
function ranges(filter) {
  if (!filter) return [[-Infinity, Date.now()]];
  if (filter.OR) return filter.OR.flatMap((item) => ranges(item));
  if (filter.date)
    return [
      [
        +(filter.date.startDate ?? -Infinity),
        +(filter.date.endDate ?? Date.now()),
      ],
    ];
  return [];
}

export async function isHealthDataAvailableAsync() {
  return true;
}
export function isObjectTypeAvailable() {
  return true;
}
export async function requestAuthorization() {
  return true;
}
export async function queryCategorySamples(identifier, options) {
  if (identifier !== ids.sleep) return [];
  return ranges(options.filter).flatMap(([from, to]) => sleepSamples(from, to));
}
export async function queryQuantitySamples(identifier, options) {
  const filter = options.filter;
  if (filter?.workout)
    return identifier === ids.heartRate ? filter.workout.heartSamples() : [];
  const samples = ranges(filter).flatMap(([from, to]) =>
    quantitySamples(identifier, from, to),
  );
  return samples.sort((a, b) => +a.startDate - +b.startDate);
}
export async function queryWorkoutSamples(options) {
  return ranges(options.filter).flatMap(([from, to]) => workouts(from, to));
}
