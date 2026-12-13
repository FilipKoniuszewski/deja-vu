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
mock.module("@kingstinct/react-native-healthkit", () => ({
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
  const { readHealth } = await import("./readHealth");
  const result = await readHealth();
  expect(result.failed).toEqual(["HRV"]);
  expect(result.rows).toHaveLength(7);
  expect(result.rows[0]).toMatchObject({ minutes: 60, hrv: null, resting: 52 });
  expect(requestAuthorization.mock.calls[0][0]).toEqual({
    toRead: [
      "HKCategoryTypeIdentifierSleepAnalysis",
      "HKQuantityTypeIdentifierHeartRateVariabilitySDNN",
      "HKQuantityTypeIdentifierRestingHeartRate",
    ],
  });
  expect(
    queryQuantitySamples.mock.calls.map(([, options]) => options.unit),
  ).toEqual(["ms", "count/min"]);
});
