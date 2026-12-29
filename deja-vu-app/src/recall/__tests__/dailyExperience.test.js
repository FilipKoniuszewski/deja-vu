import { expect, mock, test } from "bun:test";
import "../../__tests__/secureStoreMock";
import { makeFeedback } from "../../checkin/workout";
import { shiftDay } from "../../health/dayNavigation";
import { localSummary } from "../../history/localSummary";
import { compareMornings } from "../compare";
import {
  dailyPreview,
  dailyReportContext,
  dailySearch,
  dailyTraining,
} from "../dailyReport";

const reference = +new Date(2026, 6, 20);
const past = (n) => shiftDay(reference, -n);
const date = past(172);
const next = shiftDay(date, 1);
const hour = 3600000;
const morning = {
  date: reference,
  hrv: 55,
  count: 5,
  partial: false,
  minutes: 300,
};
const today = { energy: 2, rested: 3, soreness: 3, motivation: 3 };
const earlier = { ...today, energy: 1 };
const ride = {
  id: "bike",
  activity: "Cycling",
  start: date + 9 * hour,
  end: date + 10 * hour,
  seconds: 3600,
};
const feedback = makeFeedback(
  "Satisfied",
  "Harder than expected",
  "private note",
  null,
  new Date(ride.end),
);

test("close check-ins require a shared concern and no gap over one point on any scale", () => {
  const history = [1, 2, 3, 4, 5].map((n) => ({ ...morning, date: past(n) }));
  history.push({ ...morning, date: past(6), hrv: 100 });
  const scores = new Map([
    [reference, today],
    [past(1), earlier],
    [past(2), { ...today, energy: 3 }],
    [past(3), { ...today, energy: 5 }],
    [past(4), { ...earlier, soreness: 5 }],
    [past(6), today],
  ]);
  const result = compareMornings(morning, history, { scores });
  expect(result.matches).toHaveLength(5);
  expect(result.checkInDates).toEqual([past(1)]);
  scores.delete(reference);
  expect(
    compareMornings(morning, history, { scores }).checkInDates ?? [],
  ).toEqual([]);
});

async function sample({ extra = [], asOf = reference } = {}) {
  const signal = new AbortController().signal;
  const day = { ...morning, date: asOf };
  const history = [...extra, { ...day, date, hrv: 59 }];
  const scores = new Map([
    [asOf, today],
    [date, earlier],
  ]);
  const checkIn = (date, scores) => ({
    scores,
    at: date + 7 * hour,
    updatedAt: date + 7 * hour,
  });
  const priorMornings = new Map([
    [date, checkIn(date, earlier)],
    [next, checkIn(next, { ...today, energy: 4 })],
  ]);
  const entry = await dailySearch(day, "0", signal, async () => ({
    history,
    result: compareMornings(day, history, { scores }),
    scoresToday: today,
    priorMornings,
  }));
  const summaries = new Map([[date, [ride]]]);
  entry.summaries = summaries;
  const read = mock(async () => feedback);
  const score = mock(async () => []);
  const preview = async () => {
    await dailyTraining(entry, asOf, signal, score, read);
    return dailyPreview(entry, asOf);
  };
  return { day, entry, priorMornings, summaries, preview, read, score };
}

test("one rated ride works offline, retries a locked read and caches the result", async () => {
  const { entry, preview, read, score } = await sample();
  read.mockRejectedValueOnce(Error("locked"));
  expect((await preview()).experience).toBeUndefined();
  expect(entry.training.incomplete).toBe(false);
  const result = await preview();
  expect(result.closeCheckIns).toBe(1);
  const { body, outsideGroup } = result.experience;
  expect(outsideGroup).toBe(false);
  for (const detail of [
    "1/5",
    "Cycling",
    feedback.difficulty,
    feedback.satisfaction,
    "4/5",
  ])
    expect(body).toContain(detail);
  expect(localSummary(result)).toContain(body);
  expect(localSummary(result)).not.toContain(feedback.note);
  expect(await preview()).toEqual(result);
  expect(read).toHaveBeenCalledTimes(2);
  expect(score).not.toHaveBeenCalled();
});

test("an eligible morning beyond the first 20 stays local and outside all group counts", async () => {
  const closer = Array.from({ length: 20 }, (_, i) => ({
    ...morning,
    date: past(i * 7 + 1),
  }));
  const { day, preview } = await sample({ extra: closer });
  const context = () => dailyReportContext(day, "0", null);
  const before = context();
  expect(before.context.similarMornings).toBe(20);
  expect(before.context.recordedSessions).toBe(0);
  expect([...before.localDates.values()]).not.toContain(date);
  const result = await preview();
  expect(result.closeCheckIns).toBe(0);
  expect(result.experience).toMatchObject({ date, outsideGroup: true });
  expect(context()).toEqual(before);
});

test("the check-in must precede the first session and feedback must be historical", async () => {
  const { priorMornings, preview, read } = await sample();
  priorMornings.get(date).updatedAt = ride.start;
  expect((await preview()).experience).toBeUndefined();
  expect(read).not.toHaveBeenCalled();
  for (const patch of [
    { recordedAt: new Date(ride.end - 1).toISOString() },
    { updatedAt: new Date(reference).toISOString() },
  ]) {
    const sampleDay = await sample();
    sampleDay.read.mockResolvedValueOnce({ ...feedback, ...patch });
    expect((await sampleDay.preview()).experience).toBeUndefined();
  }
});

test("incomplete check-ins leave the title neutral and suppress the example", async () => {
  const { entry, preview } = await sample();
  entry.search.incompleteRanking = true;
  const result = await preview();
  expect(result.closeCheckIns).toBeUndefined();
  expect(result.checkInSummary).toContain("couldn’t be read");
  expect(result.experience).toBeUndefined();
});

test("today cannot be yesterday's historical follow-up even if its check-in is available", async () => {
  const { preview } = await sample({ asOf: next });
  const { body } = (await preview()).experience;
  expect(body).toContain(feedback.satisfaction);
  expect(body).not.toContain("4/5");
});

test("two sessions keep their own ratings and a check-in edited at the next workout is excluded", async () => {
  const { summaries, preview, read, priorMornings } = await sample();
  const run = {
    id: "run",
    activity: "Running",
    start: ride.start - hour,
    end: ride.start,
  };
  summaries.set(date, [ride, run]);
  read.mockImplementation(async (id) => (id === ride.id ? feedback : null));
  const start = next + 8 * hour;
  summaries.set(next, [{ ...run, id: "tomorrow", start, end: start + hour }]);
  priorMornings.get(next).updatedAt = start;
  const { body } = (await preview()).experience;
  expect(body).toContain("Cycling");
  expect(body).toContain("09:00");
  expect(body).not.toContain("Running");
  expect(body).not.toContain("4/5");
});

test("overlapping same-sport recordings cannot supply a rated example", async () => {
  const { summaries, preview, read } = await sample();
  summaries.set(date, [
    ride,
    { ...ride, id: "second recorder", start: ride.start + 1 },
  ]);
  const result = await preview();
  expect(result.experience).toBeUndefined();
  expect(result.training).toBeNull();
  expect(read).not.toHaveBeenCalled();
});

test("overlap spans midnight even when the second session starts outside the group", async () => {
  for (const matched of [true, false]) {
    const extra = [{ ...morning, date: past(2) }];
    if (matched) extra.push({ ...morning, date: next });
    const { summaries, preview, read } = await sample({ extra });
    const start = next - 60_000;
    summaries.set(date, [{ ...ride, start, end: start + hour }]);
    summaries.set(next, [
      { ...ride, id: "copy", start: next + 60_000, end: next + hour + 60_000 },
    ]);
    summaries.set(past(2), [
      {
        ...ride,
        id: "separate",
        start: past(2) + hour,
        end: past(2) + 2 * hour,
      },
    ]);
    const result = await preview();
    expect(result.workoutSummary).toContain("overlapping");
    expect(result.training).toBeNull();
    expect(read).not.toHaveBeenCalled();
  }
});

test("an overnight session rules out the check-in on the day it spills into", async () => {
  const night = (midnight) => ({
    id: "overnight",
    activity: "Running",
    start: midnight - hour,
    end: midnight + 8 * hour,
  });
  const a = await sample();
  a.summaries.set(date, [ride, night(next)]);
  const { body } = (await a.preview()).experience;
  expect(body).toContain("Cycling");
  expect(body).not.toContain("Next morning");
  const b = await sample();
  b.summaries.set(shiftDay(date, -1), [night(date)]);
  expect((await b.preview()).experience).toBeUndefined();
  expect(b.read).not.toHaveBeenCalled();
});
