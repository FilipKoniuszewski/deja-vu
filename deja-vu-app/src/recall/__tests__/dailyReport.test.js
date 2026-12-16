import { expect, test, mock } from "bun:test";
import { values } from "../../__tests__/secureStoreMock";
import { dailySearch, dailyText, dailyRecovery } from "../dailyReport";
import {
  subscribeMorning,
  checkInCutoff,
  writeMorning,
} from "../../checkin/store";
import { localDay } from "../../checkin/morning";
import { dailyEnabled, enableDaily } from "../../health/dailyStartup";

const date = (i) => +new Date(2026, 2, 28 + i);
function sample() {
  const history = Array.from({ length: 6 }, (_, i) => ({
    date: date(i),
    hrv: 50 + i,
  }));
  const result = {
    matches: history.filter((_, i) => i % 2 === 0),
    available: 6,
  };
  const find = mock(async () => ({ result, history }));
  const workouts = mock(async () => new Map([[date(0), ["Ride", "Run"]]]));
  const day = { date: date(6) };
  const controller = new AbortController();
  const run = (version = "0", row = day) =>
    dailySearch(row, version, controller.signal, find, workouts);
  return { day, controller, find, workouts, run };
}

test("Daily and details reuse one snapshot, ratings invalidate ranking and refresh replaces history", async () => {
  const { run, day, find, workouts } = sample();
  const entry = await run();
  expect(await run()).toBe(entry);
  expect(dailyText(entry, day.date)).toBe(
    "You logged 2 workouts on 1 of 3 matched days. Your HRV was higher the next morning in 3 of 3 comparisons.",
  );
  entry.final = { matches: [], available: 6 };
  expect(dailyText(await run(), day.date)).toBe("No close matches yet.");
  expect((await run("1")).final).toBeUndefined();
  expect(find).toHaveBeenCalledTimes(2);
  expect(workouts).toHaveBeenCalledTimes(1);
  await run("1", { ...day });
  expect(workouts).toHaveBeenCalledTimes(2);
});
test("cancellation cannot populate the next view's cache", async () => {
  const { run, controller, day, find, workouts } = sample();
  const old = run();
  controller.abort();
  await expect(old).rejects.toThrow("cancelled");
  await dailySearch(day, "0", new AbortController().signal, find, workouts);
  expect(find).toHaveBeenCalledTimes(2);
});
test("missing workout metadata leaves HRV intact and can be retried", async () => {
  const { run, day, find, workouts } = sample();
  workouts.mockRejectedValueOnce(new Error("offline"));
  expect(dailyText(await run(), day.date)).toStartWith("Your HRV");
  expect(dailyText(await run(), day.date)).toStartWith("You logged");
  expect(find).toHaveBeenCalledTimes(1);
});
test("check-in writes notify Daily and include new entries for the same date only", async () => {
  const listener = mock(() => {});
  const off = subscribeMorning(listener);
  const day = localDay(new Date(date(0)));
  const refresh = new Date(date(0) + 7 * 3600000);
  const updated = new Date(+refresh + 1000);
  await writeMorning(day, {
    status: "saved",
    updatedAt: updated.toISOString(),
  });
  expect(checkInCutoff(day, refresh)).toEqual(updated);
  expect(checkInCutoff("2026-03-29", refresh)).toEqual(refresh);
  await writeMorning(day, null);
  expect(checkInCutoff(day, refresh)).toEqual(refresh);
  off();
  expect(listener).toHaveBeenCalledTimes(2);
});
test("morning recovery is tied to the exact ranking and never exposes notes", async () => {
  const { run, day, controller } = sample();
  const entry = await run();
  const keys = [];
  for (let i = 0; i < 6; i++) {
    const key = "dejavu.morning.v1." + localDay(new Date(date(i)));
    const time = new Date(date(i) + 3600000).toISOString();
    keys.push(key);
    values.set(
      key,
      JSON.stringify({
        status: "saved",
        recordedAt: time,
        updatedAt: time,
        note: "private",
        scores: {
          rested: i % 2 ? 2 : 4,
          energy: 3,
          motivation: 3,
          soreness: 2,
        },
      }),
    );
  }
  try {
    await dailyRecovery(entry, day.date, controller.signal);
    expect(dailyText(entry, day.date)).toContain(
      "less rested the next morning in 3 of 3",
    );
    expect(dailyText(entry, day.date)).not.toContain("private");
    entry.final = { matches: entry.search.result.matches.slice(1) };
    expect(dailyText(entry, day.date)).not.toContain("rested");
  } finally {
    keys.forEach((k) => values.delete(k));
  }
});
test("automatic startup is disabled until enabled locally", async () => {
  expect(await dailyEnabled()).toBe(false);
  await enableDaily();
  expect(await dailyEnabled()).toBe(true);
  values.delete("dejavu.daily.startup.v1");
});

test("returning on a new local day advances today's report only, preserving historical selections", async () => {
  const { shouldAdvanceDaily } = await import("../../health/dailyStartup");
  const snapshot = new Date(2026, 2, 29, 1, 30);
  const now = new Date(2026, 2, 30, 0, 5);
  expect(shouldAdvanceDaily(date(1), snapshot, now)).toBe(true);
  expect(shouldAdvanceDaily(date(0), snapshot, now)).toBe(false);
  expect(shouldAdvanceDaily(date(1), snapshot, new Date(2026, 2, 29, 23))).toBe(
    false,
  );
  expect(shouldAdvanceDaily(null, snapshot, now)).toBe(false);
});
