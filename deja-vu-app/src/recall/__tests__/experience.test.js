import { test, expect } from "bun:test";
import { experience } from "../experience";
import { shiftDay } from "../../health/dayNavigation";
const date = +new Date(2026, 2, 29);
const next = shiftDay(date, 1);
const reference = shiftDay(next, 1);
const scores = { energy: 2, rested: 3, motivation: 4, soreness: 1 };
const source = { date, note: "Fikcyjny dzień", scores };
const signal = new AbortController().signal;
const iso = (d) => new Date(d + 7 * 3600000).toISOString();
const reads = {
  health: async () => ({
    night: { date, hrv: 55, count: 2, minutes: 401, partial: false },
    resting: 49,
  }),
  workouts: async () =>
    new Map([
      [
        date,
        ["a", "b"].map((id, i) => ({
          id,
          start: date + (8 + i) * 3600000,
          end: date + (9 + i) * 3600000,
          activity: "Running",
        })),
      ],
    ]),
  feedback: async (id) => ({
    status: "saved",
    version: 2,
    difficulty: "As expected",
    satisfaction: "Satisfied",
    recordedAt: new Date(date + 10 * 3600000).toISOString(),
    updatedAt: new Date(id === "a" ? reference - 1 : reference).toISOString(),
    note: "private",
  }),
  morning: async (day) => {
    expect(day).toBe("2026-03-30");
    return {
      status: "saved",
      scores,
      recordedAt: iso(next),
      updatedAt: iso(next),
      note: "private",
    };
  },
};
test("one recalled day keeps its readings, session attribution and exact next morning across DST", async () => {
  const result = await experience(source, reference, reads, signal);
  expect(result).toEqual({
    note: source.note,
    scores,
    nextScores: scores,
    sleepMinutes: 401,
    hrvMs: 55,
    restingBpm: 49,
    recordedSessions: 2,
    workouts: [
      {
        activity: "Running",
        difficulty: "As expected",
        satisfaction: "Satisfied",
      },
      { activity: "Running" },
    ],
  });
});
test("recall retains sessions but omits feedback first saved during the workout", async () => {
  const result = await experience(
    source,
    reference,
    {
      ...reads,
      feedback: async (id) => ({
        ...(await reads.feedback(id)),
        recordedAt: new Date(date + 8.5 * 3600000).toISOString(),
      }),
    },
    signal,
  );
  expect(result.workouts).toEqual([
    { activity: "Running" },
    { activity: "Running" },
  ]);
});

test("no reference-day outcomes or fabricated zeroes when reads fail", async () => {
  let calls = 0;
  const result = await experience(
    source,
    next,
    {
      ...reads,
      health: async () => ({ night: { date, partial: true, minutes: 123 } }),
      workouts: async () => {
        throw Error("offline");
      },
      morning: async () => {
        calls++;
      },
    },
    signal,
  );
  expect(calls).toBe(0);
  expect(result).toEqual({
    note: source.note,
    scores,
    sleepMinutes: null,
    hrvMs: null,
    restingBpm: null,
    recordedSessions: null,
    workouts: [],
  });
  expect(await experience(source, date, reads, signal)).toBeUndefined();
});
