import {
  isHealthDataAvailableAsync,
  queryCategorySamples,
  requestAuthorization,
} from "@kingstinct/react-native-healthkit";
import { windows, nights } from "./nights";

const sleep = "HKCategoryTypeIdentifierSleepAnalysis";
export async function readSleep() {
  if (!(await isHealthDataAvailableAsync())) return null;
  await requestAuthorization({ toRead: [sleep] });
  const now = new Date();
  const range = windows(now);
  const samples = await queryCategorySamples(sleep, {
    limit: -1,
    filter: { date: { startDate: new Date(range[6].start), endDate: now } },
  });
  return nights(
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
  );
}
