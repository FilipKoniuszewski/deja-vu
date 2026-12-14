import { expect, mock, test } from "bun:test";
import { complete, decode, localDay, makeEntry, noteLimit } from "../morning";
const values = new Map();
const setItemAsync = mock(async (key, value) => values.set(key, value));
mock.module("expo-secure-store", () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 42,
  getItemAsync: async (key) => values.get(key) ?? null,
  setItemAsync,
  deleteItemAsync: async (key) => values.delete(key),
}));
const now = new Date(2026, 0, 1, 0, 5);
const day = "2026-01-01";
const scores = { energy: 3, motivation: 4, rested: 5, soreness: 1 };

test("uses local calendar date across midnight", () => {
  expect(localDay(now)).toBe(day);
  expect(localDay(new Date(+now - 600000))).toBe("2025-12-31");
  expect(() => makeEntry("2025-12-31", scores, "", null, now)).toThrow();
});
test("requires four explicit integer ratings and bounds the note", () => {
  expect(complete(scores)).toBe(true);
  expect(complete({ energy: 1 })).toBe(false);
  for (const energy of [0, 6, 2.5, NaN])
    expect(complete({ ...scores, energy })).toBe(false);
  expect(() =>
    makeEntry(day, scores, "x".repeat(noteLimit + 1), null, now),
  ).toThrow();
});
test("skipping, saving, editing and deleting affect only the selected date", async () => {
  const { readMorning, writeMorning } = await import("../store");
  expect(await readMorning(day)).toBeNull();
  await writeMorning(day, { status: "skipped" });
  const skipped = await readMorning(day);
  expect(skipped).toEqual({ status: "skipped" });
  const first = makeEntry(day, scores, "  Early ride ", skipped, now);
  await writeMorning(day, first);
  expect(await readMorning(day)).toMatchObject({ note: "Early ride", scores });
  expect(setItemAsync.mock.calls.at(-1)[2]).toEqual({ keychainAccessible: 42 });
  await writeMorning("2025-12-31", { status: "skipped" });
  const edit = makeEntry(
    day,
    { ...scores, energy: 5 },
    "",
    first,
    new Date(+now + 60000),
  );
  await writeMorning(day, edit);
  expect(await readMorning(day)).toMatchObject({
    recordedAt: first.recordedAt,
    scores: { energy: 5 },
    note: "",
  });
  expect(edit.updatedAt).not.toBe(first.updatedAt);
  await writeMorning(day, null);
  expect(await readMorning(day)).toBeNull();
  expect(await readMorning("2025-12-31")).toEqual({ status: "skipped" });
});
test("bad records never silently become missing or skipped", () => {
  expect(() => decode("invalid")).toThrow();
  expect(() => decode('{"status":"saved","scores":{}}')).toThrow();
});

test("two workouts on the same day and the morning check-in are independent", async () => {
  const { writeMorning, readMorning, writeFeedback, readFeedback } =
    await import("../store");
  const { makeFeedback } = await import("../workout");
  const morning = makeEntry(day, scores, "", null, now);
  await writeMorning(day, morning);
  expect(await readFeedback("ride")).toBeNull();
  const ride = makeFeedback(
    "Satisfied",
    "Harder than expected",
    "  Tired legs  ",
    null,
    now,
  );
  await writeFeedback("ride", ride);
  await writeFeedback("run", { status: "skipped" });
  expect(await readFeedback("ride")).toMatchObject({
    satisfaction: "Satisfied",
    difficulty: "Harder than expected",
    note: "Tired legs",
  });
  expect(await readFeedback("run")).toEqual({ status: "skipped" });
  const run = makeFeedback(
    "Neutral",
    "Easier than expected",
    "",
    await readFeedback("run"),
    now,
  );
  await writeFeedback("run", run);
  await writeFeedback("ride", null);
  expect(await readFeedback("ride")).toBeNull();
  expect(await readFeedback("run")).toEqual(run);
  expect(await readMorning(day)).toEqual(morning);
});
test("editing keeps the original response time and updates the modification time", async () => {
  const { makeFeedback, decodeFeedback, workoutNoteLimit } = await import(
    "../workout"
  );
  const first = makeFeedback("Neutral", "Easier than expected", "", null, now);
  const later = new Date(+now + 60000);
  const edited = makeFeedback("Disappointed", "As expected", "", first, later);
  expect(edited.recordedAt).toBe(first.recordedAt);
  expect(edited.updatedAt).toBe(later.toISOString());
  expect(decodeFeedback(JSON.stringify(edited))).toEqual(edited);
  expect(() =>
    makeFeedback(
      "Neutral",
      "Easier than expected",
      "x".repeat(workoutNoteLimit + 1),
      null,
      now,
    ),
  ).toThrow();
  expect(() => makeFeedback("Unknown", "As expected", "", null, now)).toThrow();
  expect(() => decodeFeedback('{"status":"saved"}')).toThrow();
});

test("all nine combinations round trip without deriving satisfaction from effort", async () => {
  const { makeFeedback, decodeFeedback, satisfactions, difficulties } =
    await import("../workout");
  expect(satisfactions).toHaveLength(3);
  expect(difficulties).toHaveLength(3);
  for (const satisfaction of satisfactions)
    for (const difficulty of difficulties) {
      const entry = makeFeedback(satisfaction, difficulty, "", null, now);
      expect(decodeFeedback(JSON.stringify(entry))).toMatchObject({
        satisfaction,
        difficulty,
        version: 2,
      });
    }
  expect(() => makeFeedback("Satisfied", null, "", null, now)).toThrow();
  expect(() =>
    decodeFeedback(
      JSON.stringify({
        version: 2,
        status: "saved",
        satisfaction: "Neutral",
        note: "",
        recordedAt: "",
        updatedAt: "",
      }),
    ),
  ).toThrow();
});
test("prior feedback stays intact and is never automatically scored", async () => {
  const { readFeedback, writeFeedback } = await import("../store");
  const { makeFeedback } = await import("../workout");
  for (const feeling of ["Better", "The same", "Worse"]) {
    const earlier = {
      status: "saved",
      feeling,
      note: "Original note",
      recordedAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    values.set("dejavu.workout.v1.older", JSON.stringify(earlier));
    const previous = await readFeedback("older");
    expect(previous).toEqual(earlier);
    const later = new Date(+now + 60000);
    const first = makeFeedback(
      "Satisfied",
      "Harder than expected",
      "New note",
      previous,
      later,
    );
    expect(first.recordedAt).toBe(later.toISOString());
    await writeFeedback("older", first);
    const edited = makeFeedback(
      "Neutral",
      "As expected",
      "Edited",
      await readFeedback("older"),
      new Date(+later + 60000),
    );
    await writeFeedback("older", edited);
    expect((await readFeedback("older")).legacy).toEqual(earlier);
  }
});

test("running and cycling settings persist separately and reject invalid changes", async () => {
  const { readZones, saveZones } = await import("../../health/zoneStore");
  const limits = [110, 130, 150, 170];
  expect(await readZones(13)).toBeNull();
  await saveZones(13, limits);
  expect(setItemAsync.mock.calls.at(-1)[2]).toEqual({ keychainAccessible: 42 });
  expect(await readZones(37)).toBeNull();
  await saveZones(37, [115, 135, 155, 175]);
  await expect(saveZones(13, [100, 100, 100, 100])).rejects.toThrow();
  expect(await readZones(13)).toEqual(limits);
  expect(await readZones(37)).toEqual([115, 135, 155, 175]);
});
