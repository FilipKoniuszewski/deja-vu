import { expect, test } from "bun:test";
import { values } from "../../__tests__/secureStoreMock";
import { dailyEnabled, enableDaily, shouldAdvanceDaily } from "../dailyStartup";
const date = (i) => +new Date(2026, 2, 28 + i);
test("automatic startup is disabled until enabled locally", async () => {
  expect(await dailyEnabled()).toBe(false);
  await enableDaily();
  expect(await dailyEnabled()).toBe(true);
  values.delete("dejavu.daily.startup.v1");
});

test("returning on a new local day advances today's report only, preserving historical selections", async () => {
  const snapshot = new Date(2026, 2, 29, 1, 30);
  const now = new Date(2026, 2, 30, 0, 5);
  expect(shouldAdvanceDaily(date(1), snapshot, now)).toBe(true);
  expect(shouldAdvanceDaily(date(0), snapshot, now)).toBe(false);
  expect(shouldAdvanceDaily(date(1), snapshot, new Date(2026, 2, 29, 23))).toBe(
    false,
  );
  expect(shouldAdvanceDaily(null, snapshot, now)).toBe(false);
});
