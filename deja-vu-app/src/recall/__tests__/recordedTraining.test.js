import { test, expect } from "bun:test";
import { shiftDay } from "../../health/dayNavigation";
import { localDay } from "../../checkin/morning";
import { makeFeedback } from "../../checkin/workout";
import { recordedTraining, withRecordedTraining } from "../recordedTraining";
import { readSources } from "../reportSources";
import { dailyTraining } from "../dailyReport";

const ref = +new Date("2026-03-30T00:00:00");
const day = (i) => shiftDay(ref, -i);
const dates = (days) => days.map((i) => localDay(new Date(day(i))));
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
test("keep specific answers, recovery and memory links, exclude repeats and replace only a generic sample", async () => {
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
  const answer = await withRecordedTraining(snapshot, draft, false, [], hint);
  expect(answer.text.endsWith(rest)).toBe(true);
  expect(answer.text).toContain("3 rides");
  expect(answer.sources.Recovery).toEqual(draft.sources.Recovery);
  const checks = [];
  const direct = await withRecordedTraining(
    snapshot,
    draft,
    false,
    [],
    { ...hint, question: "difficulty" },
    undefined,
    undefined,
    (code) => checks.push(code),
  );
  expect(direct.text).toBe("Today\n\n" + rest);
  expect(direct.sources).toEqual({ Recovery: draft.sources.Recovery });
  expect(checks).toContain("offSport");
  expect(checks).not.toContain("kept");
  expect(
    (
      await withRecordedTraining(
        snapshot,
        { text: "Today\n\nNo comparison" },
        true,
        [answer],
        hint,
      )
    ).skipped,
  ).toEqual(["training"]);
});

test("a direct ride question counts rides alone and keeps mixed evidence labelled when too sparse", async () => {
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
  const get = (input = draft, limited = false) =>
    withRecordedTraining(snapshot, input, limited, [], {
      ...hint,
      question: "difficulty",
    });
  const answer = await get();
  expect(answer.text).toContain("3 rides with a low average HR zone");
  expect(answer.text).toContain("“As expected”");
  expect(answer.sources.Training[0].days.length).toBe(3);
  const limited = {
    text: "Today\n\nNo close comparison stood out among 5 similar mornings.",
    skipped: ["training", "familiar"],
  };
  const local = await get(limited, true);
  expect(local.text).toBe(answer.text);
  expect(local.text).not.toContain("No close comparison");
  expect(local.skipped).toEqual(["familiar"]);
  expect(local.sources.Training[0].days).toEqual(
    [3, 2, 1].map((i) => localDay(new Date(day(i)))),
  );
  const recovery = {
    text: "Today\n\nRecovery\nPaired readings.",
    sources: { Recovery: [{ metric: "hrv" }] },
  };
  const combined = await get(recovery);
  expect(combined.text).toBe(local.text + "\n\nRecovery\nPaired readings.");
  expect(combined.sources.Recovery).toEqual(recovery.sources.Recovery);
  sessions[2].activity = "Swimming";
  expect(await get(limited, true)).toEqual(limited);
  expect(await get(recovery)).toEqual(recovery);
  expect((await get()).text).toContain("multiple sports. One of four workouts");
  for (const s of sessions) s.activity = "Swimming";
  const only = await withRecordedTraining(snapshot, draft, false, [], {
    ...hint,
    question: "satisfaction",
  });
  expect(only.text).toContain(
    "None of these ratings cover the requested sport. One of four workouts",
  );
  sessions[0].activity = "Running";
  const otherSports = await withRecordedTraining(
    snapshot,
    { ...recovery, text: draft.text + "\n\nRecovery\nPaired readings." },
    false,
    [],
    { ...hint, question: "satisfaction" },
  );
  expect(otherSports.text).toBe(recovery.text);
  expect(otherSports.sources).toEqual(recovery.sources);
});

test("additional easy runs cannot hide the answers to direct questions about hard rides", async () => {
  const result = {
    matches: Array.from({ length: 7 }, (_, i) => ({ date: day(i + 1) })),
  };
  for (const n of [5, 7]) {
    const records = result.matches.slice(0, n).map((_, i) => ({
      ...session(i + 1, 40, i < 3 ? "Cycling" : "Running"),
      mean: i < 3 ? 4 : 2,
    }));
    const entry = {
      search: { result },
      summaries: new Map(records.map((w, i) => [day(i + 1), [w]])),
    };
    const read = async (id) => {
      const workout = records.find((w) => w.id === id);
      return makeFeedback(
        workout.activity === "Cycling" ? "Satisfied" : "Neutral",
        workout.activity === "Cycling" ? "Harder than expected" : "As expected",
        "",
        null,
        new Date(workout.end),
      );
    };
    await dailyTraining(
      entry,
      ref,
      new AbortController().signal,
      async () => records,
      read,
    );
    expect(entry.training.observation.name).toBe(n === 5 ? "Hard" : "Easy");
    for (const [question, answer] of [
      ["difficulty", "Harder than expected"],
      ["satisfaction", "Satisfied"],
    ]) {
      const draft = {
        text: "Today\n\nTraining\nRated workouts.\n\nRecovery\nPaired readings.",
      };
      const report = await withRecordedTraining(
        { day: { date: ref }, entry, result },
        draft,
        false,
        [],
        { ...hint, question },
      );
      expect(report.text).toContain(
        `all 3 rides with a high average HR zone “${answer}”`,
      );
      expect(report.text).toEndWith("Recovery\nPaired readings.");
      expect(report.sources.Training).toEqual([
        { metric: "training", days: dates([3, 2, 1]) },
      ]);
    }
  }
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

test("a general ride question labels ratings across sports without a usable comparison", async () => {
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
  expect(
    (await withRecordedTraining(snapshot, draft, false, [], hint)).text,
  ).toContain("multiple sports");
});

function measured(activity = "Cycling") {
  const bike = activity === "Cycling";
  const records = Array.from({ length: 8 }, (_, j) => {
    const i = j < 4 ? j + 1 : j + 2;
    return {
      ...session(i, 40, activity),
      sport: 1,
      indoor: true,
      meters: bike
        ? null
        : activity === "Swimming"
          ? i < 5
            ? 2000
            : 1920
          : i < 5
            ? 8000
            : 7680,
      watts: i < 5 ? 200 : 195,
      hr: i < 5 ? 144 : 138,
    };
  });
  const summaries = new Map(
    records.map((w) => [new Date(w.start).setHours(0, 0, 0, 0), [w]]),
  );
  const snapshot = {
    entry: { summaries },
    day: { date: ref },
    result: { matches },
  };
  const calls = [];
  const lookup = (key) => async (id) => {
    calls.push([key, id]);
    return records.find((w) => w.id === id)[key];
  };
  const index = { records, power: lookup("watts"), averageHR: lookup("hr") };
  const draft = { text: "Today\n\nRecovery\nPaired readings." };
  const controller = new AbortController();
  const get = (question = hint.question, recent = [], explain) =>
    withRecordedTraining(
      snapshot,
      draft,
      false,
      recent,
      { ...hint, sport: activity, question },
      index,
      controller.signal,
      explain,
    );
  return { get, records, calls, index, controller, draft, summaries, snapshot };
}

test("pair once per date before reading power and compare HR only at similar output", async () => {
  const { get, records, calls, summaries } = measured();
  records[0].watts = 300;
  const duplicate = {
    ...records[0],
    id: "second",
    start: records[0].start - 10000,
  };
  records.push(duplicate);
  summaries.get(day(1)).push(duplicate);
  const result = await get();
  expect(result.text).toContain("200 W vs 195 W");
  expect(result.text).toContain("3 of 4 pairs");
  expect(result.text).toContain("144 vs 138 bpm");
  expect(result.text).toContain("Recovery\nPaired readings.");
  expect(calls.filter(([key]) => key === "hr")).toHaveLength(6);
  expect(calls.flat()).not.toContain("second");
  expect(result.sources.Training.map((g) => new Set(g.days).size)).toEqual([
    4, 4, 3, 3,
  ]);
  expect((await get("experience", [result])).text).not.toContain("200 W");
});

test("moving an HR gap changes both HR source groups and preserves all output dates in history", async () => {
  const { get, records } = measured();
  for (const gap of [1, 2]) {
    records[gap - 1].hr = null;
    const report = await get();
    expect(report.text).toContain("3 of 4 pairs");
    expect(report.text).toContain("144 vs 138 bpm");
    const saved = readSources(
      JSON.stringify(report.sources),
      localDay(new Date(ref)),
    );
    const all = [4, 3, 2, 1];
    const retained = all.filter((i) => i !== gap);
    expect(saved.Training).toEqual([
      { metric: "recorded", days: dates(all) },
      { metric: "reference", days: dates([9, 8, 7, 6]) },
      { metric: "heartMatch", days: dates(retained) },
      { metric: "heartOther", days: dates(retained.map((i) => i + 5)) },
    ]);
    records[gap - 1].hr = 144;
  }
});

test("pace units differ for runs and swims and missing HR never becomes zero", async () => {
  for (const [activity, pace] of [
    ["Running", "5:00/km vs 5:13/km"],
    ["Swimming", "2:00/100 m vs 2:05/100 m"],
  ]) {
    const { get, records, calls } = measured(activity);
    records[0].hr = null;
    records[1].hr = null;
    const result = await get();
    expect(result.text).toContain(pace);
    expect(result.text).not.toContain("bpm");
    expect(calls.flat()).not.toContain("watts");
  }
});

test("separate settings and durations, skip missing power and retain the original sources on cancellation", async () => {
  for (const patch of [{ indoor: false }, { seconds: 1800 }, { watts: null }]) {
    const { get, records } = measured();
    for (const i of [0, 1]) Object.assign(records[i], patch);
    expect((await get()).text).not.toContain(" W");
  }
  const { get, index, controller, calls, draft } = measured();
  expect(await get("difficulty")).toBe(draft);
  expect(calls).toHaveLength(0);
  index.power = async () => {
    controller.abort();
    return 200;
  };
  expect((await get()).text).not.toContain(" W");
  expect(calls).toHaveLength(0);
  const swim = measured("Swimming");
  swim.records[0].swimLocation = 1;
  swim.records[1].swimLocation = 1;
  expect((await swim.get()).text).not.toContain("/100 m");
});

test("tiny differences do not displace duration, while a clear difference in power stands alone", async () => {
  const { get, records, calls } = measured();
  for (const r of records) {
    r.hr = 140;
    r.watts = r.watts === 200 ? 201 : 200;
  }
  expect((await get()).text).not.toContain(" W");
  calls.length = 0;
  for (const r of records) if (r.watts === 201) r.watts = 225;
  const report = await get();
  expect(report.text).toContain("225 W vs 200 W");
  expect(report.text).not.toContain("bpm");
  expect(calls.flat()).not.toContain("hr");
});

test("selection explains lost pairs without changing the report or disclosing values", async () => {
  const { get, records } = measured();
  const checks = [];
  const explain = (code, count) => checks.push([code, count]);
  records[0].watts = null;
  records[1].hr = null;
  const actual = await get("experience", [], explain);
  expect(actual).toEqual(await get());
  expect(checks).toEqual([
    ["cycling", undefined],
    ["days", 4],
    ["other", 4],
    ["short", undefined],
    ["pairs", 4],
    ["power", 3],
    ["effort", 3],
    ["heart", 2],
    ["small", undefined],
    ["summary", undefined],
  ]);
  checks.length = 0;
  records[1].watts = null;
  await get("experience", [], explain);
  expect(checks.slice(-2)).toEqual([
    ["power", 2],
    ["summary", undefined],
  ]);
  checks.length = 0;
  await get("difficulty", [], explain);
  expect(checks).toEqual([
    ["direct", undefined],
    ["sparse", undefined],
  ]);
});

function ratedRides() {
  const data = measured();
  const sessions = data.records.slice(0, 3).map((w, i) => ({
    ...w,
    date: day(i + 1),
    rating: { difficulty: "As expected", satisfaction: "Satisfied" },
  }));
  data.snapshot.entry.training = { observation: { name: "Easy", sessions } };
  const line =
    "You rated all 3 easy workouts across 3 distinct matched mornings as satisfying.";
  data.draft.text =
    "Today\n\nTraining\n" + line + "\n\nRecovery\nPaired readings.";
  data.draft.sources = {
    Training: [
      {
        metric: "training",
        days: sessions.map((w) => localDay(new Date(w.date))).sort(),
      },
    ],
  };
  return { ...data, line, sessions };
}

test("fresh satisfaction no longer blocks comparisons and both samples keep their own sources", async () => {
  const { get, line, draft } = ratedRides();
  const checks = [];
  const report = await get("experience", [], (code) => checks.push(code));
  expect(report.text).toContain("200 W vs 195 W");
  expect(report.text).toContain(line);
  expect(report.text).toContain("Recovery\nPaired readings.");
  expect(checks).toContain("combined");
  expect(report.sources.Training.map((g) => g.days.length)).toEqual([4, 4, 3]);
  expect(
    readSources(JSON.stringify(report.sources), localDay(new Date(ref))),
  ).toEqual(report.sources);
  const next = await get("experience", [report]);
  expect(next.text).not.toContain("200 W");
  expect((await get("experience", [draft])).text).not.toContain(line);
});

test("missing power keeps useful ratings and an explicit rating question still takes precedence", async () => {
  const { get, calls, records, draft } = ratedRides();
  expect((await get("satisfaction")).text).toContain(
    "3 rides with a low average HR zone",
  );
  expect(calls).toHaveLength(0);
  records.forEach((w) => (w.watts = null));
  expect(await get()).toEqual(draft);
  expect(calls.length).toBeGreaterThan(0);
});

test("measurements never inherit ratings for a different sport", async () => {
  const { get, line, sessions } = ratedRides();
  sessions[1].activity = "Swimming";
  const result = await get();
  expect(result.text).toContain("200 W");
  expect(result.text).not.toContain(line);
  expect(result.sources.Training).toHaveLength(2);
});

test("repeat checks recognize both parts independently, and an unavailable index preserves ratings", async () => {
  const { draft, get, line, snapshot } = ratedRides();
  const report = await get();
  expect(report.text).toContain("\nRatings · " + line);
  const { recentObservations } = await import("../yearHistory");
  const history = recentObservations([report]);
  expect(history.training(line)).toBe(true);
  expect(
    history.training(
      report.text.split("Training\n")[1].split("\nRatings · ")[0],
    ),
  ).toBe(true);
  expect(await withRecordedTraining(snapshot, draft, false, [], hint)).toEqual(
    draft,
  );
});

test("a larger rated sample survives if the combined text would be too long", async () => {
  const { draft, get, sessions } = ratedRides();
  sessions.push(...[4, 5].map((i) => ({ ...sessions[0], date: day(i) })));
  draft.sources.Training[0].days = sessions
    .map((w) => localDay(new Date(w.date)))
    .sort();
  draft.text =
    "Today\n\nTraining\nYou rated five rides. " + "Extra detail. ".repeat(12);
  const checks = [];
  expect(await get("experience", [], (code) => checks.push(code))).toBe(draft);
  expect(checks).toContain("power");
  expect(checks).toContain("larger");
  expect(checks).not.toContain("measured");
});

test("general notes without a sport can use a clear historical leader without inferring today's plan", async () => {
  const { snapshot, index, controller, draft, summaries, calls } = ratedRides();
  const checks = [];
  const get = (question) =>
    withRecordedTraining(
      snapshot,
      draft,
      false,
      [],
      { ...hint, question, sport: "none", previous: "Swimming" },
      index,
      controller.signal,
      (code) => checks.push(code),
    );
  expect(await get("difficulty")).toBe(draft);
  expect(calls).toHaveLength(0);
  expect((await get("experience")).text).toContain("200 W vs 195 W");
  expect(checks).toContain("historical");
  expect(checks).not.toContain("sequenceMissing");
  for (const i of [1, 2, 3, 4])
    summaries.get(day(i)).push(session(i, 30, "Swimming"));
  calls.length = 0;
  expect(await get("experience")).toBe(draft);
  expect(checks).toContain("tie");
  expect(calls).toHaveLength(0);
});

test("an exact duration match cannot strand a day whose only partner is already taken", async () => {
  const { records, get, calls } = measured();
  // 40 can use either 40 or 37. The 44-minute ride can only use 40.
  const minutes = [40, 44, 60, 75, 40, 37, 60, 100];
  records.forEach((w, i) => (w.seconds = minutes[i] * 60));
  const result = await get();
  expect(result.text).toContain("200 W vs 195 W");
  expect(result.sources.Training[0].days).toHaveLength(3);
  expect(calls.filter(([kind]) => kind === "watts")).toHaveLength(6);
  records.reverse();
  expect(await get()).toEqual(result);
});

test("a larger sample reports the paired distribution even when the medians nearly agree", async () => {
  const { records, index, snapshot, summaries, controller, draft } =
    measured("Swimming");
  const get = async () => {
    const checks = [];
    const report = await withRecordedTraining(
      snapshot,
      draft,
      false,
      [],
      { ...hint, sport: "Swimming" },
      index,
      controller.signal,
      (code) => checks.push(code),
    );
    return { report, checks };
  };
  records.forEach((w) => {
    w.hr = 130;
    w.meters = 2000;
  });
  for (const offset of [11, 12, 13, 14]) {
    const w = { ...records[0], ...session(offset, 40, "Swimming") };
    records.push(w);
    summaries.set(day(offset), [w]);
    if (offset % 2 === 1)
      snapshot.result = {
        matches: [...snapshot.result.matches, { date: day(offset) }],
      };
  }
  records[0].meters = 2400;
  records[1].meters = 240000 / 140;
  const { report, checks } = await get();
  expect(report.text).toContain("4 of 6");
  expect(report.text).toContain("2:00/100 m");
  expect(report.text).not.toContain("bpm");
  expect(checks).toContain("spread");
  expect(report.sources.Training.map((g) => g.days.length)).toEqual([6, 6]);
  for (const w of records) w.meters = 2000;
  expect((await get()).report.text).toContain("all 6");
  for (const w of records.slice(0, 4))
    w.meters =
      w.id.startsWith("1") || w.id.startsWith("2") ? 2400 : 240000 / 140;
  records[8].meters = 2400;
  records[10].meters = 240000 / 140;
  const wide = (await get()).report.text;
  expect(wide).toContain("more than 5%");
  expect(wide).not.toContain("0 of");
});

test("five ratings from three dates do not outweigh four independent pairs", async () => {
  const { draft, get, sessions } = ratedRides();
  sessions.push(
    ...sessions.slice(0, 2).map((w, i) => ({ ...w, id: "extra" + i })),
  );
  draft.sources.Training[0].days = sessions
    .map((w) => localDay(new Date(w.date)))
    .sort();
  draft.text =
    "Today\n\nTraining\nYou rated five rides. " + "Extra detail. ".repeat(12);
  expect((await get("experience")).text).toContain("200 W vs 195 W");
});

function ratedPairs(activity = "Cycling") {
  const { records, index, controller, snapshot, draft } = measured(activity);
  const feedback = new Map(
    records.map((w, i) => [
      w.id,
      {
        status: "saved",
        version: 2,
        recordedAt: new Date(w.end).toISOString(),
        updatedAt: new Date(w.end).toISOString(),
        difficulty: i < 4 ? "Harder than expected" : "As expected",
      },
    ]),
  );
  const show = () =>
    withRecordedTraining(
      snapshot,
      draft,
      false,
      [],
      { ...hint, sport: activity },
      index,
      controller.signal,
      undefined,
      async (id) => feedback.get(id),
    );
  return { records, feedback, show, snapshot };
}

test("paired difficulty survives a small HR gap and missing HR without implying a heart rate", async () => {
  const { records, feedback, show } = ratedPairs();
  for (const w of records) w.hr = 140;
  for (const w of records.slice(0, 4)) w.hr = 141;
  feedback.get(records[0].id).difficulty = "As expected";
  const report = await show();
  expect(report.text).toContain("4 pairs of rides");
  expect(report.text).toContain("3 of 4 felt harder than expected");
  expect(report.text).toContain("all 4 felt as expected or easier");
  expect(report.text).not.toContain("bpm");
  expect(report.sources.Training.map((g) => [g.metric, g.days.length])).toEqual(
    [
      ["ratedMatch", 4],
      ["ratedOther", 4],
    ],
  );
  for (const w of records) w.hr = null;
  expect(await show()).toEqual(report);
  records[0].watts = 300;
  const subset = await show();
  expect(subset.text).toContain("3 of 3 felt harder than expected");
  expect(subset.sources.Training[0].days).not.toContain(
    localDay(new Date(day(1))),
  );
  feedback.get(records[1].id).updatedAt = new Date(ref).toISOString();
  expect((await show()).text).not.toContain("harder than expected");
});

test("paired difficulty needs both ratings on at least half the comparable pairs, even without HR", async () => {
  const { records, feedback, show, snapshot } = ratedPairs();
  for (const w of records) w.hr = null;
  feedback.delete(records[0].id);
  for (const offset of [11, 12, 13, 14, 15, 16]) {
    const w = { ...records[0], ...session(offset, 40) };
    records.push(w);
    snapshot.entry.summaries.set(day(offset), [w]);
    if (offset % 2 === 1)
      snapshot.result.matches = [
        ...snapshot.result.matches,
        { date: day(offset) },
      ];
    if (offset === 14)
      expect((await show()).text).toContain("3 of 3 felt harder than expected");
  }
  expect((await show()).text).not.toContain("harder than expected");
});

test("pace comparisons omit tied difficulty counts and exclude incomplete ratings", async () => {
  const { records, feedback, show } = ratedPairs("Running");
  for (const w of records) w.hr = null;
  feedback.delete(records[0].id);
  const report = await show();
  expect(report.text).toContain("average pace");
  expect(report.sources.Training.map((g) => g.days.length)).toEqual([3, 3]);
  for (const f of feedback.values()) f.difficulty = "Harder than expected";
  expect((await show()).text).not.toContain("harder than expected");
});

test("a rated subset cannot reverse the heart rate contrast of the full sample", async () => {
  const { records, feedback, show } = ratedPairs();
  // Four matched rides have a median of 145 bpm. Among the three with
  // ratings the median is 130 bpm, below the other rides' 138 bpm.
  records[0].hr = records[1].hr = 130;
  records[2].hr = records[3].hr = 160;
  feedback.delete(records[3].id);
  const report = await show();
  expect(report.text).toContain("145 vs 138 bpm");
  expect(report.text).not.toContain("harder than expected");
  expect(report.sources.Training.map((g) => g.days.length)).toEqual([4, 4]);
});

test("joint HR and difficulty use the same pairs and prior edits, never a partial rating", async () => {
  const { records, feedback, show } = ratedPairs();
  const first = await show();
  expect(first.text).toContain(
    "4 of 4 felt harder than expected. On other days, all 4 felt as expected or easier",
  );
  expect(first.text).toContain("144 bpm after similar mornings vs 138 bpm");
  expect(
    readSources(JSON.stringify(first.sources), localDay(new Date(ref))),
  ).toEqual(first.sources);
  feedback.get(records[1].id).updatedAt = new Date(ref).toISOString();
  expect((await show()).text).toContain(
    "3 of 3 felt harder than expected. On other days, all 3 felt as expected or easier",
  );
  feedback.delete(records[2].id);
  expect((await show()).text).not.toContain("harder than expected");
  expect((await show()).text).toContain("200 W vs 195 W");
});
test("matching prioritizes the same previous sport among equal-duration partners", async () => {
  const { records, get } = measured();
  const before = (w) => ({
    ...w,
    id: w.id + "before",
    sport: 37,
    activity: "Running",
    start: w.start - 3600000,
    end: w.start - 1,
  });
  records.push(before(records[0]), before(records[7]));
  records[0].watts = 300;
  records[7].watts = 300;
  expect((await get()).text).toContain("all 4 pairs");
});

function comparableSwims() {
  const data = measured("Swimming");
  const { records, summaries, snapshot, index, draft, controller } = data;
  for (const i of [11, 12, 13, 14, 15, 16]) {
    const w = { ...records[0], ...session(i, 40, "Swimming") };
    records.push(w);
    summaries.set(day(i), [w]);
    if (i % 2)
      snapshot.result = {
        matches: [...snapshot.result.matches, { date: day(i) }],
      };
  }
  records.forEach((w) => {
    w.hr = 130;
    w.meters = 2000;
  });
  const get = (recent = [], explain) =>
    withRecordedTraining(
      snapshot,
      draft,
      false,
      recent,
      { ...hint, sport: "Swimming" },
      index,
      controller.signal,
      explain,
    );
  return { ...data, get };
}

test("a recent swim pace distribution makes room for paired HR on exactly the eligible dates", async () => {
  const { records, get } = comparableSwims();
  const prior = { ...(await get()), topic: "swimming/spread" };
  expect(prior.text).toContain("Median swim pace");
  records[0].hr = 133;
  records[1].hr = 127;
  records[2].hr = 132;
  records[3].hr = null;
  const checks = [];
  const report = await get(
    [{ ...prior, text: prior.text.replace("2:00", "2:01") }],
    (k) => checks.push(k),
  );
  expect(report.text).toContain("6 pairs of swims");
  expect(report.text).toContain("at least 3 bpm higher in 1");
  expect(report.text).toContain("at least 3 bpm lower in 1");
  expect(report.text).toContain("within 2 bpm in 4");
  expect(report.sources.Training.map((g) => g.days.length)).toEqual([6, 6]);
  expect(report.sources.Training[0].days).not.toContain(
    localDay(new Date(day(4))),
  );
  expect(checks).toContain("heartSpread");
  expect(
    readSources(JSON.stringify(report.sources), localDay(new Date(ref))),
  ).toEqual(report.sources);
  expect(
    (await get([{ ...report, topic: "swimming/heartSpread" }, prior])).text,
  ).not.toContain("within 2 bpm");
});
test("missing topic metadata cannot bring back an identical paired HR observation", async () => {
  const { get } = comparableSwims();
  const prior = { ...(await get()), topic: "swimming/spread" };
  const heart = await get([prior]);
  expect(heart.text).toContain("within 2 bpm in all 7");
  expect((await get([heart, prior])).text).not.toContain("within 2 bpm");
  const changed = { ...prior, text: prior.text.replace("2:00", "2:01") };
  expect((await get([heart, changed])).text).toBe(prior.text);
});
test("different sports, sparse readings and a clear HR contrast preserve the original comparison", async () => {
  const { get, records } = comparableSwims();
  const prior = { ...(await get()), topic: "swimming/spread" };
  expect(
    (await get([{ text: "Other wording", topic: "running/spread" }])).text,
  ).toBe(prior.text);
  records[0].meters = 2500;
  records[1].hr = null;
  expect((await get([prior])).text).toContain("Median swim pace");
  records.forEach((w, i) => {
    w.hr = i < 4 ? 144 : 130;
    w.meters = 2000;
  });
  expect((await get([prior])).text).toContain("144 vs 130 bpm");
});

test("close HR in every pair is described without zero buckets or repeated HR copy", async () => {
  const { records, get } = comparableSwims();
  const prior = { ...(await get()), topic: "swimming/spread" };
  const report = await get([prior]);
  expect(report.text).toContain("within 2 bpm in all 7");
  expect(report.text).not.toContain("higher in");
  records[0].hr = 134;
  const next = await get([
    { ...report, topic: "swimming/heartSpread" },
    { ...prior, text: prior.text.replace("2:00", "2:01") },
  ]);
  expect(next.text).toContain("Median swim pace");
});

test("topic choice follows saved metadata even when the previous wording is unrelated", async () => {
  const { get } = comparableSwims();
  const result = await get([
    {
      text: "Today\n\nTraining\nA different translation.",
      topic: "swimming/spread",
    },
  ]);
  expect(result.text).toContain("within 2 bpm in all 7");
});

test("legacy wording alone does not identify a topic", async () => {
  const { get } = comparableSwims();
  const prior = await get();
  const result = await get([{ text: prior.text.replace("2:00", "2:01") }]);
  expect(result.text).toBe(prior.text);
});

test("only the chosen comparison identifies the training topic", async () => {
  const { trainingTopic } = await import("../../history/reportChecks");
  for (const [codes, topic] of [
    [["cycling", "spread", "larger"], undefined],
    [["cycling", "spread", "duration"], "cycling/duration"],
    [["running", "measured"], "running/output"],
    [["strength", "sequence"], "strength/sequence"],
    [["swimming", "spread", "measured", "heartSpread"], "swimming/heartSpread"],
    [["measured"], undefined],
  ])
    expect(trainingTopic(new Set(codes))).toBe(topic);
});

test("fresh ratings break a distinct-day tie only against a known recurring topic when both cannot fit", async () => {
  const { draft, get, sessions, records } = ratedRides();
  sessions.push({ ...sessions[0], ...records[3], date: day(4) });
  draft.sources.Training[0].days = sessions
    .map((w) => localDay(new Date(w.date)))
    .sort();
  draft.text =
    "Today\n\nTraining\nAcross 4 similar mornings, you were satisfied with all 4 rated rides with a low average HR zone. Some intensity levels were estimated.";
  const text = "Yesterday\n\nTraining\nMedian power was 199 W vs 194 W.";
  for (const topic of [undefined, "running/output", "cycling/duration"]) {
    const report = await get("experience", [{ text, topic }]);
    expect(report.text).toContain("200 W vs 195 W");
    expect(report.text).not.toContain("satisfied");
  }
  const recurring = [{ text, topic: "cycling/output" }];
  expect(await get("experience", recurring)).toEqual(draft);
  delete draft.sources.Training;
  expect((await get("experience", recurring)).text).toContain("200 W vs 195 W");
});

test("the paired swim pace summary leaves room for difficulty and its satisfaction count", async () => {
  const { snapshot, records, draft, get } = comparableSwims();
  const sessions = records.slice(0, 3).map((w) => ({
    ...w,
    date: new Date(w.start).setHours(0, 0, 0, 0),
    rating: { difficulty: "Harder than expected", satisfaction: "Satisfied" },
  }));
  sessions[2].rating.satisfaction = "Neutral";
  snapshot.entry.training = { observation: { name: "Hard", sessions } };
  const days = sessions.map((s) => localDay(new Date(s.date))).sort();
  draft.sources = { Training: [{ metric: "training", days }] };
  const line =
    "Across 3 similar mornings, 3 of 3 rated workouts with a high average HR zone (partly estimated) felt harder than expected, and you were satisfied with 2 of those 3.";
  draft.text = "Today\n\nTraining\n" + line;
  const matched = new Set(snapshot.result.matches.map((m) => m.date));
  for (const w of records)
    if (!matched.has(new Date(w.start).setHours(0, 0, 0, 0))) w.meters = 1970;
  const report = await get();
  expect(report.text).toContain("2:00/100 m");
  expect(report.text).toContain("2:02/100 m");
  expect(report.text).toContain(line);
  expect(report.sources.Training.at(-1)).toEqual({ metric: "training", days });
  expect(report.text.split("Training\n")[1].length).toBeLessThanOrEqual(320);
});
