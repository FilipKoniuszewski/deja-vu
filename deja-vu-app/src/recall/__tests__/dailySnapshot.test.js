import { expect, test } from "bun:test";
import { values } from "../../__tests__/secureStoreMock";
import { localDay } from "../../checkin/morning";
import { feedbackRevision, morningRevision } from "../../checkin/store";
import { zoneRevision } from "../../health/zoneStore";
import { shiftDay } from "../../health/dayNavigation";
import { dailySearch } from "../dailyReport";
import { dailySnapshot } from "../dailySnapshot";

test("Daily keeps the chosen matches and week, waits for skip or save, and never sends lookups", async () => {
  const date = new Date().setHours(0, 0, 0, 0);
  const day = {
    date,
    hrv: 65,
    count: 1,
    minutes: 401,
    partial: false,
    refreshedAt: new Date(),
  };
  const prior = shiftDay(date, -3);
  const result = { matches: [{ date: prior }], available: 5 };
  const controller = new AbortController();
  const signal = controller.signal;
  const entry = await dailySearch(
    day,
    morningRevision() + "-" + zoneRevision(),
    signal,
    async () => ({ history: [], result }),
  );
  entry.summaries = new Map([
    [
      prior,
      [
        {
          id: "private-id",
          start: prior + 60000,
          end: prior + 3600000,
          activity: "Cycling",
          label: "Ride",
        },
      ],
    ],
  ]);
  const week = {
    sessions: 1,
    measured: 1,
    complete: true,
    points: 42,
    estimated: false,
  };
  const snapshot = { entry, result, day, week, feedback: feedbackRevision() };
  const build = (notes = true) =>
    dailySnapshot(snapshot, { reports: true, notes }, signal);
  const key = "dejavu.morning.v1." + localDay(new Date(date));
  const workout = "dejavu.workout.v1.private-id";
  const existing = values.get(key);
  try {
    values.delete(key);
    expect(await build()).toBeNull();
    const time = new Date(prior + 3600000).toISOString();
    values.set(
      workout,
      JSON.stringify({
        version: 2,
        status: "saved",
        difficulty: "As expected",
        satisfaction: "Satisfied",
        note: "Fictional ride",
        recordedAt: time,
        updatedAt: time,
      }),
    );
    values.set(key, JSON.stringify({ status: "skipped" }));
    const { context } = await build();
    expect(context.reference.scoresOutOfFive).toBeNull();
    expect(context.reference.previousSevenDays).toEqual(week);
    expect(context.experiences[0].workouts[0].note).toBe("Fictional ride");
    expect(JSON.stringify(context)).not.toContain("private-id");
    expect(JSON.stringify((await build(false)).context)).not.toContain(
      "Fictional ride",
    );
    const saved = values.get(workout);
    values.set(
      workout,
      JSON.stringify({
        ...JSON.parse(saved),
        updatedAt: new Date(date).toISOString(),
      }),
    );
    // The workout rating and its note were the only evidence for a sparse report.
    expect(await build()).toBeNull();
    values.set(workout, saved);
    snapshot.week = { ...week, complete: false };
    expect((await build()).context.reference.previousSevenDays).toBeNull();
    const edited = new Date(date).setHours(16, 20);
    values.set(
      key,
      JSON.stringify({
        status: "saved",
        recordedAt: new Date(new Date(date).setHours(8)).toISOString(),
        updatedAt: new Date(edited).toISOString(),
        scores: { energy: 2, rested: 3, motivation: 4, soreness: 1 },
        note: "After work",
      }),
    );
    const late = (await build()).context;
    expect(late.reference.scoresOutOfFive).toBeNull();
    expect(late.laterCheckIn.updatedLocalTime).toBe("16:20");
    entry.final = { ...result };
    expect(await build()).toBeNull();
    entry.final = undefined;
    controller.abort();
    expect(await build()).toBeNull();
  } finally {
    values.delete(workout);
    if (existing === undefined) values.delete(key);
    else values.set(key, existing);
  }
});

test("one documented workout matching today's check-in survives the five-memory limit without exposing timing", async () => {
  const date = new Date().setHours(0, 0, 0, 0);
  const day = {
    date,
    hrv: 65,
    count: 1,
    minutes: 401,
    partial: false,
    refreshedAt: new Date(),
  };
  const matches = Array.from({ length: 7 }, (_, i) => ({
    date: shiftDay(date, -2 * (i + 1)),
    score: 99 - i,
    minutes: 401,
    hrv: 65,
  }));
  const result = { matches, available: 7 };
  const signal = new AbortController().signal;
  const entry = await dailySearch(
    day,
    morningRevision() + "-" + zoneRevision(),
    signal,
    async () => ({ history: [], result }),
  );
  entry.summaries = new Map();
  const snapshot = {
    entry,
    result,
    day,
    week: null,
    feedback: feedbackRevision(),
  };
  const previous = new Map(values);
  const stamp = (time) => new Date(time).toISOString();
  const hour = 3600000;
  function check(d, motivation, h = 0) {
    values.set(
      "dejavu.morning.v1." + localDay(new Date(d)),
      JSON.stringify({
        status: "saved",
        scores: { energy: 3, motivation, soreness: 1, rested: 3 },
        updatedAt: stamp(d + h * hour),
        recordedAt: stamp(d),
        note: "",
      }),
    );
  }
  function workout(
    index,
    sport,
    startHour,
    feedbackHour,
    satisfaction = "Neutral",
  ) {
    const d = matches[index].date;
    const id = "private-" + sport + index;
    const start = d + hour * startHour;
    const list = entry.summaries.get(d) ?? [];
    entry.summaries.set(d, [
      ...list.filter((w) => w.id !== id),
      { start, end: start + hour, id, activity: sport },
    ]);
    values.set(
      "dejavu.workout.v1." + id,
      JSON.stringify({
        status: "saved",
        version: 2,
        satisfaction,
        difficulty: "As expected",
        note: sport === "Running" ? "Fictional note" : "",
        recordedAt: stamp(d + hour * feedbackHour),
        updatedAt: stamp(d + hour * feedbackHour),
      }),
    );
  }
  const build = async (notes = true) =>
    (await dailySnapshot(snapshot, { reports: true, notes }, signal)).context;
  try {
    check(date, 1);
    matches.forEach(({ date: d }, i) => {
      check(d, i >= 5 ? 2 : 4, 8);
      workout(i, "Running", i === 6 ? 7 : 10, i === 5 ? 10 : 12);
    });
    workout(6, "Cycling", 11, 13);
    const context = await build();
    expect(context.localMemories.map((m) => m.source)).toEqual([
      "m7",
      "m1",
      "m2",
      "m3",
      "m4",
    ]);
    expect(context.localMemories[0].workout.activity).toBe("Cycling");
    expect(JSON.stringify(context)).not.toMatch(
      /private-|recordedAt|updatedAt|relevance/,
    );
    workout(6, "Cycling", 11, 13, "Disappointed");
    expect((await build()).localMemories[0].source).toBe("m7");
    expect((await build(false)).localMemories).toBeUndefined();
    check(date, 3);
    expect((await build()).localMemories.map((m) => m.source)).toEqual([
      "m1",
      "m2",
      "m3",
      "m4",
      "m5",
    ]);
    check(date, 1);
    const ride = "dejavu.workout.v1.private-Cycling6";
    values.set(
      ride,
      JSON.stringify({
        ...JSON.parse(values.get(ride)),
        updatedAt: stamp(date),
        note: "Edited today",
      }),
    );
    const edited = await build();
    expect(edited.localMemories[0].source).toBe("m1");
    expect(JSON.stringify(edited)).not.toContain("Edited today");
    workout(6, "Cycling", 11, 13);
    check(date, 1, 14);
    expect((await build()).localMemories[0].source).toBe("m1");
  } finally {
    values.clear();
    for (const [key, value] of previous) values.set(key, value);
  }
});
