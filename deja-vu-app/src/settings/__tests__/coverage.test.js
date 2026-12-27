import { expect, test } from "bun:test";
import { localDay } from "../../checkin/morning";
import { readCoverage } from "../coverage";

const now = +new Date(2026, 2, 31, 10);
const time = (d, h = 0) => +new Date(2026, 2, d, h);
const iso = (d, h) => new Date(time(d, h)).toISOString();
function fixture() {
  const entries = new Map(),
    workouts = new Map(),
    feedback = new Map();
  function add(d, h, motivation, activity = "Running") {
    const date = time(d);
    const id = "private-" + d + "-" + h;
    const entry = {
      status: "saved",
      recordedAt: iso(d, 6),
      updatedAt: iso(d, 6),
      scores: { energy: 3, soreness: 4, motivation, rested: 3 },
      note: "personal",
    };
    entries.set(localDay(new Date(date)), entry);
    workouts.set(date, [
      ...(workouts.get(date) ?? []),
      { id, activity, start: time(d, h), end: time(d, h + 1) },
    ]);
    const rating = {
      status: "saved",
      version: 2,
      recordedAt: iso(d, h + 1),
      updatedAt: iso(d, h + 1),
      satisfaction: "Neutral",
      difficulty: "As expected",
      note: "personal",
    };
    feedback.set(id, rating);
    return { entry, rating };
  }
  const reads = {
    morning: async (day) => entries.get(day) ?? null,
    workouts: async () => workouts,
    feedback: async (id) => feedback.get(id) ?? null,
  };
  return {
    add,
    reads,
    run: () => readCoverage(now, new AbortController().signal, reads),
  };
}

test("complete sessions and distinct days stay separate within each sport and score group", async () => {
  const { add, run } = fixture();
  for (const d of [25, 26, 28, 29]) add(d, 8, d < 28 ? 2 : 3);
  add(25, 11, 2);
  add(29, 14, 3);
  add(29, 16, 3, "Cycling");
  const result = await run();
  expect(result).toMatchObject({
    saved: 4,
    notes: 4,
    eligible: 4,
    training: {
      total: 7,
      rated: 7,
      paired: { sessions: 7, days: 4 },
    },
  });
  const [runSport, ride] = result.training.activities;
  expect(
    runSport.comparisons.find((c) => c.label.startsWith("Motivation")),
  ).toMatchObject({
    target: { sessions: 3, days: 2, enough: true },
    other: { sessions: 3, days: 2, enough: true },
  });
  expect(
    runSport.comparisons.find((c) => c.label.startsWith("Muscle")),
  ).toMatchObject({
    target: { sessions: 6 },
    other: { sessions: 0, enough: false },
  });
  expect(ride.paired).toEqual({ sessions: 1, days: 1, enough: false });
  expect(JSON.stringify(result)).not.toMatch(/personal|private-/);
});

test("exclude late edits, early feedback, skipped and legacy ratings from complete histories", async () => {
  const { add, run } = fixture();
  add(22, 9, 2).entry.updatedAt = iso(22, 9);
  add(23, 16, 2).entry.updatedAt = iso(23, 13);
  add(24, 8, 2).rating.recordedAt = iso(24, 8);
  add(25, 8, 2).rating.status = "skipped";
  delete add(26, 8, 2).rating.version;
  add(27, 8, 2).entry.status = "skipped";
  add(28, 8, 2).entry.note = "  ";
  const result = await run();
  expect(result).toMatchObject({
    saved: 6,
    notes: 5,
    eligible: 5,
    training: {
      total: 7,
      rated: 5,
      paired: { sessions: 1, days: 1 },
    },
  });
});

test("local calendar boundaries span DST, missing HealthKit is not a zero count", async () => {
  const { reads, run } = fixture();
  const dates = new Set();
  reads.morning = async (day) => {
    dates.add(day);
    return null;
  };
  reads.workouts = async () => {
    throw Error("unavailable");
  };
  const result = await run();
  expect(result.training).toBeNull();
  expect(dates.size).toBe(365);
  expect(dates.has("2026-03-29")).toBe(true);
  expect(dates.has("2026-03-31")).toBe(false);
  expect(result.start).toBe(+new Date(2025, 2, 31));
  expect(result.last).toBe(time(30));
});

test("read failures and cancellation cannot produce partial coverage", async () => {
  const { add, reads, run } = fixture();
  add(25, 8, 2);
  reads.feedback = async () => {
    throw Error("locked");
  };
  await expect(run()).rejects.toThrow("locked");
  const controller = new AbortController();
  reads.morning = async () => {
    controller.abort();
    return null;
  };
  await expect(readCoverage(now, controller.signal, reads)).rejects.toThrow(
    "cancelled",
  );
});

test("possible duplicates count exact sport and time groups without merging records", async () => {
  const { reads, run } = fixture();
  const runAt = (
    id,
    activity = "Running",
    start = time(29, 8),
    end = time(29, 9),
  ) => ({ id, activity, start, end });
  const rows = [
    runAt("a"),
    runAt("b"),
    runAt("c"),
    runAt("bike", "Cycling"),
    runAt("bike", "Cycling"),
    runAt("d", "Running", time(29, 8) + 1),
    runAt("e", "Running", time(29, 8), time(29, 9) - 1),
    runAt("f", "Other workout"),
    runAt("g", "Other workout"),
    runAt("j", "Other"),
    runAt("k", "Other"),
    runAt("h", "Swimming", time(29, 9)),
    runAt("i", "Swimming", time(29, 9)),
  ];
  reads.workouts = async () => new Map([[time(29), rows]]);
  expect((await run()).training).toMatchObject({
    total: rows.length,
    possibleDuplicateGroups: 1,
  });
  rows.push(runAt("second-bike", "Cycling"));
  expect((await run()).training.possibleDuplicateGroups).toBe(2);
});

test("the historical cutoff affects complete sessions but not saved rating counts", async () => {
  const { add, run } = fixture();
  add(29, 8, 2).rating.updatedAt = new Date(time(31) - 1).toISOString();
  add(30, 8, 2).rating.updatedAt = iso(31, 0);
  expect((await run()).training).toMatchObject({
    rated: 2,
    paired: { sessions: 1, days: 1 },
  });
});
