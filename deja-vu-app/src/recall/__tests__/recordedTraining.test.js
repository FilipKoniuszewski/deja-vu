import { test, expect } from "bun:test";
import { shiftDay } from "../../health/dayNavigation";
import { localDay } from "../../checkin/morning";
import { recordedTraining, withRecordedTraining } from "../recordedTraining";
import { readSources } from "../reportSources";

const ref = +new Date("2026-03-30T00:00:00");
const day = (i) => shiftDay(ref, -i);
const matches = [1, 2, 3, 4, 5].map((i) => ({ date: day(i) }));
const hint = { question: "experience", sport: "Cycling", previous: "none" };
const session = (i, minutes, activity = "Cycling") => ({
  id: String(i) + activity,
  activity,
  seconds: 60 * minutes,
  start: day(i) + 10 * 3600000,
  end: day(i) + 11 * 3600000 + minutes * 60000,
});
function fixtures() {
  const rows = new Map();
  for (const i of [1, 2, 3, 6, 7, 8, 9, 10])
    rows.set(day(i), [session(i, i < 6 ? 40 : 60)]);
  return rows;
}
test("a duration comparison works without ratings or notes and uses disjoint calendar dates", () => {
  const rows = fixtures();
  const result = recordedTraining(ref, matches, rows);
  expect(result.body).toContain("3 of 5 days");
  expect(result.body).toContain("40 min versus 60 min");
  expect(result.sources.map((s) => s.days.length)).toEqual([3, 5]);
  const sources = { Training: result.sources };
  expect(readSources(JSON.stringify(sources), localDay(new Date(ref)))).toEqual(
    sources,
  );
  expect(
    recordedTraining(ref, matches, rows, { ...hint, sport: "Running" }),
  ).toBeUndefined();
  expect(
    recordedTraining(ref, matches, rows, { ...hint, sport: "none" }),
  ).toBeUndefined();
});
test("duplicate IDs, pauses, missing durations, future sessions and double days cannot inflate the sample", () => {
  const rows = fixtures();
  const first = session(1, 40);
  rows.set(day(1), [first, first, { ...first, id: "later", seconds: 2400 }]);
  rows.set(day(2), [session(2, NaN), { ...session(2, 60), end: ref + 1 }]);
  rows.set(ref, [session(0, 40)]);
  expect(recordedTraining(ref, matches, rows, hint)).toBeUndefined();
  rows.set(day(2), [session(2, 40)]);
  const r = recordedTraining(ref, matches, rows, hint);
  expect(r.body).toContain(
    "3 of 5 days with similar mornings, you logged 4 rides",
  );
  expect(r.body).toContain("40 min");
});
test("a previous sport is confirmed, missing predecessors stay unknown, two sports still count as one preceding day", () => {
  const rows = new Map([[day(1), [session(1, 30, "Swimming")]]]);
  for (let i = 2; i <= 18; i += 2) {
    rows.set(day(i), [session(i, i <= 6 ? 40 : 60)]);
    if (i !== 18)
      rows.set(day(i + 1), [
        session(i + 1, 60, "Running"),
        ...(i <= 6 ? [session(i + 1, 30, "Swimming")] : []),
      ]);
  }
  const get = () =>
    recordedTraining(ref, [], rows, { ...hint, previous: "Swimming" });
  expect(get().body).toContain("3 rides the day after swimming");
  expect(get().sources.map((s) => s.days.length)).toEqual([3, 5]);
  rows.delete(day(1));
  expect(get()).toBeUndefined();
});
test("keep specific answers, recovery and memory links, exclude repeats and replace only a generic sample", () => {
  const snapshot = {
    day: { date: ref },
    entry: {
      summaries: fixtures(),
      training: {
        observation: {
          sessions: [
            { activity: "Swimming", rating: { difficulty: "As expected" } },
          ],
        },
      },
    },
    result: { matches },
  };
  const rest =
    "Recovery\nPaired readings.\n\nSomething familiar\nEarlier\nA ride.";
  const draft = {
    text: "Today\n\nTraining\nRated swims.\n\n" + rest,
    sources: {
      Training: [{ metric: "training" }],
      Recovery: [{ metric: "hrv" }],
    },
  };
  const answer = withRecordedTraining(snapshot, draft, false, [], hint);
  expect(answer.text.endsWith(rest)).toBe(true);
  expect(answer.text).toContain("3 rides");
  expect(answer.sources.Recovery).toEqual(draft.sources.Recovery);
  expect(
    withRecordedTraining(snapshot, draft, false, [], {
      ...hint,
      question: "difficulty",
    }),
  ).toMatchObject({ text: expect.stringContaining("different sport") });
  expect(
    withRecordedTraining(
      snapshot,
      { text: "Today\n\nNo comparison" },
      true,
      [answer.text],
      hint,
    ).skipped,
  ).toEqual(["training"]);
});

test("a direct ride question counts rides alone and keeps mixed evidence labelled when too sparse", () => {
  const rows = fixtures();
  const sessions = [1, 2, 3, 4].map((i) => ({
    ...session(i, 40, i === 4 ? "Swimming" : "Cycling"),
    date: day(i),
    rating: {
      difficulty: i === 4 ? "Harder than expected" : "As expected",
      satisfaction: "Satisfied",
    },
  }));
  const snapshot = {
    day: { date: ref },
    entry: {
      summaries: rows,
      training: { observation: { name: "Easy", sessions } },
    },
    result: { matches },
  };
  const draft = {
    text: "Today\n\nTraining\nOne of four workouts felt harder than expected.",
  };
  const get = () =>
    withRecordedTraining(snapshot, draft, false, [], {
      ...hint,
      question: "difficulty",
    });
  expect(get().text).toContain("3 easy rides");
  expect(get().text).toContain("“As expected”");
  expect(get().sources.Training[0].days.length).toBe(3);
  sessions[2].activity = "Swimming";
  expect(get().text).toContain("multiple sports");
});

test("one missing duration does not invalidate a season or change the most frequent sport", () => {
  const rows = fixtures();
  rows.set(day(30), [{ ...session(30, 45), seconds: undefined }]);
  const result = recordedTraining(ref, matches, rows, hint);
  expect(result?.body).toContain("40 min versus 60 min");
  expect(result?.body).toContain("with recorded duration");
  for (const i of [1, 2, 3, 4]) {
    rows.set(day(i), [
      ...(rows.get(day(i)) ?? []),
      { ...session(i, 45, "Running"), seconds: undefined },
    ]);
  }
  expect(recordedTraining(ref, matches, rows)).toBeUndefined();
});

test("a general ride question labels ratings across sports without a usable comparison", () => {
  const snapshot = {
    day: { date: ref },
    entry: {
      summaries: new Map(),
      training: {
        observation: {
          sessions: [
            { activity: "Swimming", rating: { difficulty: "As expected" } },
            { activity: "Cycling", rating: { difficulty: "As expected" } },
          ],
        },
      },
    },
    result: { matches },
  };
  const draft = { text: "Today\n\nTraining\nYou rated four workouts." };
  expect(withRecordedTraining(snapshot, draft, false, [], hint).text).toContain(
    "multiple sports",
  );
});
