import { expect, test } from "bun:test";
import { fictionalNotes } from "../../../scripts/reportNotes";
import { shiftDay } from "../../health/dayNavigation";
import { reportContextV2 } from "../reportContextV2";

const enabled = { reports: true, notes: true };
const build = (input) => reportContextV2(input, enabled);

test("explicit report consent and a saved or skipped check-in are required", () => {
  const input = fictionalNotes();
  const day = input.reference.date;
  expect(reportContextV2(input, { reports: false, notes: true })).toBeNull();
  input.entries.delete(day);
  expect(build(input)).toBeNull();
  input.entries.set(day, { status: "skipped" });
  const { context } = build(input);
  expect(context.reference.scoresOutOfFive).toBeNull();
  expect(context.reference.note).toBeUndefined();
  expect(context.experiences.length).toBe(1);
  expect(build({ ...input, matches: [] })).toBeNull();
});

test("disabling notes removes prose without changing numerical evidence", () => {
  const input = fictionalNotes();
  const withNotes = build(input).context;
  const { context } = reportContextV2(input, { reports: true, notes: false });
  expect(context.version).toBe(2);
  expect(context.experiences).toEqual([]);
  expect(JSON.stringify(context)).not.toMatch(
    /"note"|Nogi|Interwały|zmobilizować/,
  );
  expect(context.training).toEqual(withNotes.training);
  expect(context.nextMorning).toEqual(withNotes.nextMorning);
  expect(context.reference.previousSevenDays.sessions).toBe(2);
  input.week.complete = false;
  const sparse = build(input).context;
  expect(sparse.reference.previousSevenDays).toBeNull();
  expect(sparse.recordedSessions).toBe(9);
});

test("the two workouts retain separate ratings, source tokens and original wording", () => {
  const input = fictionalNotes();
  const ride = input.sessions[0];
  const run = input.sessions.at(-1);
  input.sessions.push(ride, {
    ...ride,
    id: "outside",
    start: input.reference.date,
    note: "outside",
  });
  input.entries.get(input.reference.date).scores.extra = "private";
  ride.rating.extra = "private";
  const { context, localDates, localWorkouts } = build(input);
  expect(context.reference.note).toBe("Po pracy trudno mi się zmobilizować.");
  expect(context.experiences).toHaveLength(1);
  const example = context.experiences[0];
  expect(localDates.get(example.source)).toBe(input.matches[0].date);
  expect(example.morning.note).toBe("Nogi świeże, ale brakuje mi motywacji.");
  expect(example.nextMorning.note).toBe(
    "Spałem długo, a rano nadal niewyspany.",
  );
  expect(example.recordedSessions).toBe(2);
  expect(example.workouts).toHaveLength(2);
  for (const [i, workout] of [ride, run].entries()) {
    const row = example.workouts[i];
    expect(localWorkouts.get(row.source)).toBe(workout.id);
    expect(row.note).toBe(workout.note);
    expect(row.satisfaction).toBe(workout.rating.satisfaction);
    expect(row.difficulty).toBe(workout.rating.difficulty);
  }
  expect(context.nextMorning.group).toBe("1 workout");
  expect(context.nextMorning.hrv.sources).not.toContain(example.source);
  const json = JSON.stringify(context);
  expect(json).not.toMatch(
    /private|outside|fictional-|localDates|localWorkouts|recordedAt|updatedAt/,
  );
  for (const date of [...localDates.values(), input.reference.date])
    expect(json).not.toContain(String(date));
});

test("a late edit is separate from the morning, with no timestamp or note without permission", () => {
  const input = fictionalNotes();
  const day = input.reference.date;
  const entry = input.entries.get(day);
  const time = new Date(day);
  time.setHours(12);
  entry.updatedAt = time.toISOString();
  expect(build(input).context.reference.note).toBe(entry.note);
  time.setMinutes(15);
  entry.updatedAt = time.toISOString();
  const { context } = build(input);
  expect(context.reference.scoresOutOfFive).toBeNull();
  expect(context.reference.note).toBeUndefined();
  expect(context.laterCheckIn).toEqual({
    updatedLocalTime: "12:15",
    scoresOutOfFive: entry.scores,
    note: entry.note,
  });
  const numeric = reportContextV2(input, { reports: true, notes: false });
  expect(numeric.context.laterCheckIn.note).toBeUndefined();
  entry.updatedAt = new Date(shiftDay(day, 1)).toISOString();
  expect(build(input)).toBeNull();
});

test("a single experience uses the exact local next morning across DST and never today", () => {
  const input = fictionalNotes();
  const date = +new Date(2026, 2, 29);
  const next = shiftDay(date, 1);
  const today = shiftDay(date, 2);
  const original = input.entries.get(input.reference.date);
  const entry = (d, note, hour = 8) => {
    const time = new Date(new Date(d).setHours(hour)).toISOString();
    return { ...original, note, recordedAt: time, updatedAt: time };
  };
  input.reference.date = today;
  input.matches = [{ date }, { date: next }];
  input.entries = new Map([
    [shiftDay(date, -1), entry(shiftDay(date, -1), "unrelated")],
    [date, entry(date, "first")],
    [next, entry(next, "second")],
    [today, entry(today, "today")],
  ]);
  input.sessions = undefined;
  const { context, localCheckIns } = build(input);
  const shared = context.experiences[0].nextMorning.source;
  expect(context.experiences[1].morning.source).toBe(shared);
  expect(localCheckIns.get(shared)).toBe(next);
  expect(context.experiences[0].nextMorning.note).toBe("second");
  expect(context.experiences[1].nextMorning).toBeUndefined();
  expect(context.experiences[0].recordedSessions).toBeNull();
  expect(JSON.stringify(context.experiences)).not.toMatch(/today|unrelated/);
  input.entries.set(next, entry(next, "late", 13));
  expect(build(input).context.experiences).toHaveLength(1);
  input.entries.delete(date);
  expect(build(input)).toBeNull();
});

test("a workout note without consent cannot qualify an otherwise empty report", () => {
  const input = fictionalNotes();
  const day = input.reference.date;
  input.matches = input.matches.slice(0, 1);
  input.entries = new Map([[day, { status: "skipped" }]]);
  input.sessions = [{ ...input.sessions[0], rating: null }];
  expect(reportContextV2(input, { reports: true, notes: false })).toBeNull();
  const { context } = build(input);
  expect(context.training).toBeNull();
  expect(context.experiences[0].workouts[0].note).toBe(input.sessions[0].note);
  expect(context.experiences[0].workouts[0].difficulty).toBeUndefined();
  input.sessions[0].note = "   ";
  expect(build(input)).toBeNull();
});

test("Daily projects the same five Explore mornings, including rated workouts without notes", async () => {
  const { extendContext } = await import("../reportContextV2");
  const { memories } = await import("../memories");
  const { outcomes } = await import("../outcomes");
  const input = fictionalNotes();
  const { matches, sessions, entries, history, reference } = input;
  const nextDay = outcomes(matches, history, reference.date, 1);
  const scores = new Map([...entries].map(([d, e]) => [d, e.scores]));
  const notes = new Map([...entries].map(([d, e]) => [d, e.note]));
  const expected = memories({ matches, sessions, scores, notes, nextDay });
  const base = build(input);
  const project = (consent) =>
    extendContext(input, consent, () => base, { matches, nextDay }).context;
  const result = project(enabled);
  expect(result.localMemories).toHaveLength(5);
  expect(
    result.localMemories.map((m) => base.localDates.get(m.source)),
  ).toEqual(expected.map((m) => m.match.date));
  expect(
    result.localMemories.some((m) => m.workout?.difficulty && !m.workout.note),
  ).toBe(true);
  expect(result.localMemories.map((m) => m.energyChange)).toEqual(
    expected.map((m) => m.energy),
  );
  expect(result.localMemories.map((m) => m.hrvChangeMs)).toEqual(
    expected.map((m) => m.hrv),
  );
  expect(JSON.stringify(result.localMemories)).not.toMatch(
    /"date"|"id"|"start"|"updatedAt"/,
  );
  expect(result.training).toEqual(base.context.training);
  expect(result.nextMorning).toEqual(base.context.nextMorning);
  expect(
    project({ reports: true, notes: false }).localMemories,
  ).toBeUndefined();
});
