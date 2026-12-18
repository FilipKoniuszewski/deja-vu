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
    const time = new Date(prior + 60000).toISOString();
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
