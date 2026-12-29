import { fictionalProfile } from "../../../scripts/fictionalProfiles";
import { expect, test, mock } from "bun:test";
import { values } from "../../__tests__/secureStoreMock";
import {
  dailySearch,
  finalizeRanking,
  dailyPreview,
  dailyReportQuality,
  dailyReportContext,
  dailyRecovery,
  dailyRecoveryLoads,
  dailyTraining,
  dailyWorkouts,
} from "../dailyReport";
import { writeFeedback } from "../../checkin/store";
import { localDay } from "../../checkin/morning";
import { shiftDay } from "../../health/dayNavigation";
import { followUps } from "../followUps";
import { workoutCountBand } from "../trainingSummary";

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
  const workouts = mock(
    async () =>
      new Map([
        [
          date(0),
          [
            { id: "a", label: "Ride" },
            { id: "b", label: "Run" },
          ],
        ],
      ]),
  );
  const day = { date: date(6) };
  const controller = new AbortController();
  const run = (version = "0", row = day) =>
    dailySearch(row, version, controller.signal, find);
  const complete = async (version, row) => {
    const entry = await run(version, row);
    await dailyWorkouts(entry, controller.signal, workouts);
    return entry;
  };
  return { day, controller, find, workouts, run: complete, rank: run };
}

test("Daily and details reuse one snapshot, ratings invalidate ranking and refresh replaces history", async () => {
  const { run, day, find, workouts } = sample();
  const entry = await run();
  expect(await run()).toBe(entry);
  expect(dailyPreview(entry, day.date)).toEqual({
    headline: "3 similar mornings",
    workoutSummary: "2 workouts on 1 day",
    training: null,
    averageHrv: "+1 ms",
    recovery: "Your HRV was higher the next morning in 3 of 3 comparisons.",
  });
  entry.final = { matches: [], available: 6 };
  expect(dailyPreview(await run(), day.date).headline).toBe(
    "No close matches among 6 earlier mornings.",
  );
  expect((await run("1")).final).toBeUndefined();
  expect(find).toHaveBeenCalledTimes(2);
  expect(workouts).toHaveBeenCalledTimes(1);
  await run("1", { ...day });
  expect(workouts).toHaveBeenCalledTimes(2);
});
test("cancellation cannot populate the next view's cache", async () => {
  const { run, controller, day, find } = sample();
  const old = run();
  controller.abort();
  await expect(old).rejects.toThrow("cancelled");
  await dailySearch(day, "0", new AbortController().signal, find);
  expect(find).toHaveBeenCalledTimes(2);
});
test("missing workout metadata leaves HRV intact and can be retried", async () => {
  const { run, day, find, workouts } = sample();
  workouts.mockRejectedValueOnce(new Error("offline"));
  expect(dailyPreview(await run(), day.date).recovery).toStartWith("Your HRV");
  expect(dailyPreview(await run(), day.date).workoutSummary).toBe(
    "2 workouts on 1 day",
  );
  expect(find).toHaveBeenCalledTimes(1);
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
    expect(dailyPreview(entry, day.date).recovery).toContain(
      "Your HRV rose and you felt less rested in 3 of 3 comparisons with both measures.",
    );
    expect(dailyPreview(entry, day.date).recovery).not.toContain("private");
    entry.final = { matches: entry.search.result.matches.slice(1) };
    expect(dailyPreview(entry, day.date).recovery).not.toContain("rested");
  } finally {
    keys.forEach((k) => values.delete(k));
  }
});
test("ranking is usable before metadata and an aborted read cannot publish late results", async () => {
  const { rank, day, controller } = sample();
  const entry = await rank();
  let finish;
  const pending = dailyWorkouts(entry, controller.signal, (signal) => {
    expect(signal).toBe(controller.signal);
    return new Promise((resolve) => {
      finish = resolve;
    });
  });
  expect(dailyPreview(entry, day.date).recovery).toStartWith("Your HRV");
  controller.abort();
  finish(new Map([[date(0), [{ id: "a", label: "Ride" }]]]));
  await pending;
  expect(entry.summaries).toBeNull();
});

function ratedWorkout(id) {
  const start = date(id === "c" ? 2 : 0) + (id === "b" ? 10 : 8) * 3600000;
  return { id, start, end: start + 3600000 };
}

async function trainingSample() {
  const { run, day, controller } = sample();
  const entry = await run();
  entry.summaries.set(date(0), ["a", "b"].map(ratedWorkout));
  entry.summaries.set(date(2), [ratedWorkout("c"), { id: "skip" }]);
  entry.summaries.set(date(3), [{ id: "outside" }]);
  const read = mock(async (id) =>
    id === "skip"
      ? { status: "skipped" }
      : {
          status: "saved",
          version: 2,
          recordedAt: new Date(ratedWorkout(id).end).toISOString(),
          updatedAt: new Date(date(6) - 1).toISOString(),
          note: "private",
          satisfaction: "Satisfied",
          difficulty: id === "a" ? "As expected" : "Harder than expected",
        },
  );
  const score = mock(async (_dates, ids) =>
    [...ids].map((id) => ({ ...ratedWorkout(id), mean: 4 })),
  );
  const load = () =>
    dailyTraining(entry, day.date, controller.signal, score, read);
  return {
    entry,
    score,
    read,
    load,
    controller,
    context: () => dailyReportContext(day, "0", null),
    quality: () => dailyReportQuality(entry, day.date),
    text: () => dailyPreview(entry, day.date),
  };
}

test("Daily highlights only rated matched workouts, keeps HRV and reuses the result", async () => {
  const { entry, score, read, load, text, quality } = await trainingSample();
  await load();
  await load();
  expect(score).toHaveBeenCalledTimes(1);
  expect(score.mock.calls[0][1]).toEqual(new Set(["a", "b", "c"]));
  expect(read).toHaveBeenCalledTimes(4);
  expect(text().training).toStartWith(
    "2 of the 3 rated workouts with a high average HR zone felt harder than expected.",
  );
  expect(text().recovery).toContain("Your HRV");
  expect(text().headline).toBe("3 similar mornings");
  expect(text().workoutSummary).toBe("4 workouts across 2 days");
  expect(text().training).toEndWith("You were satisfied with both.");
  expect(JSON.stringify(entry.training)).not.toContain("private");
  expect(entry.training.observation).toMatchObject({
    total: 3,
    ratedDays: 2,
    classifiedSessions: null,
    withoutRating: null,
    satisfaction: { Satisfied: 3 },
    harderAndSatisfied: 2,
    text: "2 of the 3 rated workouts with a high average HR zone felt harder than expected.",
  });
  expect(quality().workout).toMatchObject({
    placement: "caveat",
    total: 3,
    possible: null,
    reasons: expect.arrayContaining(["unknownCoverage"]),
  });
  await writeFeedback("a", null);
  expect(text().training).toBeNull();
  expect(quality().workout.placement).toBe("omit");
  await load();
  expect(score).toHaveBeenCalledTimes(2);
  entry.final = { matches: entry.search.result.matches.slice(1) };
  expect(text().training).toBeNull();
});
test("Daily excludes feedback recorded before completion or edited at the start of the report day", async () => {
  for (const change of [
    { recordedAt: new Date(ratedWorkout("c").end - 1).toISOString() },
    { updatedAt: new Date(date(6)).toISOString() },
  ]) {
    const { read, load, text } = await trainingSample();
    const original = read.getMockImplementation();
    read.mockImplementation(async (id) => {
      const feedback = await original(id);
      return id === "c" ? { ...feedback, ...change } : feedback;
    });
    await load();
    expect(text().training).toBeNull();
    expect(text().workoutSummary).toBe("4 workouts across 2 days");
  }
});

test("Daily counts satisfaction only among the harder sessions, including zero", async () => {
  for (const overlap of [0, 1]) {
    const { read, load, text } = await trainingSample();
    const original = read.getMockImplementation();
    read.mockImplementation(async (id) => {
      const feedback = await original(id);
      if (id === "c" || (id === "b" && !overlap))
        return { ...feedback, satisfaction: "Neutral" };
      return feedback;
    });
    await load();
    expect(text().training).toEndWith(
      "You were satisfied with " + overlap + " of those 2.",
    );
  }
});

test("Daily avoids heart reads for insufficient ratings or a single rated day", async () => {
  const { entry, score, read, load, text } = await trainingSample();
  read.mockResolvedValueOnce(null);
  await load();
  expect(score).not.toHaveBeenCalled();
  expect(text().training).toBeNull();
  entry.final = { ...entry.search.result };
  entry.summaries.get(date(0)).push({ id: "extra" });
  entry.summaries.delete(date(2));
  await load();
  expect(score).not.toHaveBeenCalled();
});
test("Daily ignores late training observations after cancellation or reranking", async () => {
  for (const abort of [true, false]) {
    const { entry, controller, load, score, text } = await trainingSample();
    const original = score.getMockImplementation();
    score.mockImplementationOnce(async (...args) => {
      if (abort) controller.abort();
      else entry.final = { ...entry.search.result };
      return original(...args);
    });
    await load();
    expect(entry.training).toBeUndefined();
    expect(text().training).toBeNull();
  }
});

test("one unreadable workout preserves the other ratings and retries on revisit", async () => {
  const { entry, read, load, text } = await trainingSample();
  entry.summaries.get(date(0)).unshift(ratedWorkout("locked"));
  read.mockRejectedValueOnce(new Error("locked"));
  await load();
  expect(text().training).toContain(
    "2 of the 3 rated workouts with a high average HR zone",
  );
  expect(text().training).not.toContain("satisfied");
  await load();
  expect(text().training).toContain(
    "3 of the 4 rated workouts with a high average HR zone",
  );
  expect(text().training).toEndWith("You were satisfied with all 3.");
});

test("Daily groups next-day HRV by recorded count only when metadata is available", async () => {
  const { rank, day } = sample();
  const entry = await rank();
  expect(dailyPreview(entry, day.date).recovery).toStartWith("Your HRV");
  entry.summaries = new Map();
  expect(dailyPreview(entry, day.date).recovery).toContain(
    "After days with no recorded workouts, your HRV was higher",
  );
  for (const { date } of entry.search.result.matches)
    entry.summaries.set(date, [{ id: String(date) }]);
  expect(dailyPreview(entry, day.date).recovery).toContain(
    "After days with one recorded workout, your HRV was higher",
  );
  entry.summaries.delete(date(0));
  expect(dailyPreview(entry, day.date).recovery).not.toContain("After days");
});

test("Daily prioritizes rested pairs and keeps HRV in the same group with its own denominator", async () => {
  const { rank } = sample();
  const entry = await rank();
  const result = entry.search.result;
  const scores = new Map();
  entry.summaries = new Map();
  result.matches = [];
  entry.search.history = [];
  for (let i = 0; i < 9; i++) {
    const d = date(i * 2),
      next = date(i * 2 + 1);
    result.matches.push({ date: d });
    entry.search.history.push(
      { date: d, hrv: 50 },
      { date: next, hrv: i === 0 ? null : i < 4 ? 45 : 70 },
    );
    if (i < 4) {
      entry.summaries.set(d, [{ id: "a" + i }, { id: "b" + i }]);
      scores.set(d, { rested: 4 });
      scores.set(next, { rested: 2 });
    }
  }
  entry.personal = { result, scores };
  const text = dailyPreview(entry, date(18)).recovery;
  expect(text).toContain(
    "After days with multiple recorded workouts, you felt less rested the next morning in 4 of 4 comparisons.",
  );
  expect(text).toContain(
    "Your HRV was lower the next morning in 3 of 3 comparisons.",
  );
  expect(dailyPreview(entry, date(18)).averageHrv).toBe("−5 ms");
  entry.search.history[3].hrv = null;
  expect(dailyPreview(entry, date(18)).averageHrv).toBeUndefined();
  expect(dailyPreview(entry, date(18)).recovery).not.toContain("HRV");
});

test("headline counts workouts on selected dates only and distinguishes missing metadata from zero", async () => {
  const { rank, day } = sample();
  const entry = await rank();
  entry.final = { matches: [{ date: date(0) }] };
  expect(dailyPreview(entry, day.date).headline).toBe("1 similar morning");
  expect(dailyPreview(entry, day.date).workoutSummary).toBeUndefined();
  entry.summaries = new Map([[date(2), [{ id: "outside" }]]]);
  expect(dailyPreview(entry, day.date).workoutSummary).toBe(
    "No workouts were found that day.",
  );
  entry.summaries.set(date(0), [{ id: "inside" }]);
  expect(dailyPreview(entry, day.date)).toEqual({
    headline: "1 similar morning",
    workoutSummary: "You logged 1 workout on that day.",
    training: null,
    recovery: "",
  });
});

test("sparse Daily counts both sessions on one day and never infers rest", async () => {
  const { run, day } = sample();
  const entry = await run();
  entry.search.history[1].hrv = null;
  const preview = () => dailyPreview(entry, day.date);
  expect(preview().workoutSummary).toBe(
    "You logged 2 workouts on 1 of those days.",
  );
  entry.summaries.set(date(2), [{ id: "c" }]);
  expect(preview().workoutSummary).toBe(
    "You logged 3 workouts on 2 of those days.",
  );
  entry.summaries.set(date(4), [{ id: "d" }]);
  expect(preview().workoutSummary).toBe("You logged 4 workouts on all 3 days.");
  entry.summaries.clear();
  expect(preview().workoutSummary).toBe(
    "No workouts were found on those days.",
  );
  entry.summaries = null;
  expect(preview().workoutSummary).toBeUndefined();
  entry.search.history[1].hrv = 51;
  expect(preview().recovery).toContain("3 of 3 comparisons");
});

test("no close match distinguishes one comparison from unavailable history", async () => {
  const { run, day } = sample();
  const entry = await run();
  entry.final = { matches: [], available: 1 };
  expect(dailyPreview(entry, day.date)).toEqual({
    headline: "The only comparable morning wasn’t a close match.",
  });
  entry.final.available = 0;
  expect(dailyPreview(entry, day.date)).toEqual({
    headline: "No comparable mornings yet.",
  });
});

test("Daily averages every paired HRV change including increases, ties and explicit zero", async () => {
  const { rank, day } = sample();
  const entry = await rank();
  const history = entry.search.history;
  function preview(changes) {
    changes.forEach((value, i) => {
      history[2 * i + 1].hrv = history[2 * i].hrv + value;
    });
    return dailyPreview(entry, day.date);
  }
  const mixed = preview([-8, -4, 2]);
  expect(mixed.recovery).toContain("lower the next morning in 2 of 3");
  expect(mixed.averageHrv).toBe("−3.3 ms");
  expect(preview([-2, 0, 2]).averageHrv).toBe("0 ms");
  expect(preview([-1, 0, 5]).averageHrv).toBe("+1.3 ms");
  expect(preview([-0.01, 0, 0]).averageHrv).toBe("0 ms");
});

async function loadSample() {
  const { rank, day, controller } = sample();
  const entry = await rank();
  const dates = entry.search.result.matches.map((m) => m.date);
  entry.summaries = new Map(
    dates.map((date, i) => [date, [{ id: String(i) }]]),
  );
  const read = mock(
    async () =>
      new Map(
        dates.map((d, i) => [d, { name: "High load", estimated: i === 1 }]),
      ),
  );
  const load = () =>
    dailyRecoveryLoads(entry, day.date, controller.signal, read);
  return {
    entry,
    dates,
    read,
    load,
    controller,
    preview: () => dailyPreview(entry, day.date),
  };
}
test("Daily shows count first, then an estimated load on equal coverage without reranking", async () => {
  const { entry, dates, read, load, preview } = await loadSample();
  expect(preview().recovery).toStartWith(
    "After days with one recorded workout",
  );
  await load();
  await load();
  expect(read).toHaveBeenCalledTimes(1);
  expect(read.mock.calls[0][0]).toEqual(new Set(dates));
  expect(preview().recovery).toStartWith("After high-load days, your HRV");
  expect(preview().recovery).toContain("Includes estimated loads.");
  expect(preview().averageHrv).toBe("+1 ms");
  entry.final = { ...entry.search.result };
  expect(preview().recovery).not.toContain("high-load");
});
test("Daily skips impossible load groups and keeps the count summary on failure", async () => {
  const { entry, dates, read, load, preview } = await loadSample();
  const summaries = entry.summaries;
  entry.summaries = null;
  await load();
  entry.summaries = summaries;
  summaries.delete(dates[0]);
  await load();
  expect(read).not.toHaveBeenCalled();
  // Yesterday's follow-up would be the reference morning itself.
  entry.search.result.matches.push({ date: date(5) });
  summaries.set(date(5), [{ id: "yesterday" }]);
  await load();
  expect(read).not.toHaveBeenCalled();
  entry.search.result.matches.pop();
  summaries.set(dates[0], [{ id: "a" }]);
  read.mockRejectedValueOnce(new Error("locked"));
  await expect(load()).rejects.toThrow("locked");
  expect(preview().recovery).toStartWith(
    "After days with one recorded workout",
  );
  await load();
  expect(preview().recovery).toStartWith("After high-load days");
});
test("the load deadline cancels only the optional read and permits a retry", async () => {
  const { entry, controller, load, read, preview } = await loadSample();
  const before = preview();
  const late = Promise.withResolvers();
  read.mockReturnValueOnce(late.promise);
  await dailyRecoveryLoads(entry, date(6), controller.signal, read, 1);
  expect(read.mock.calls[0][1].aborted).toBe(true);
  expect(controller.signal.aborted).toBe(false);
  late.resolve(new Map());
  await late.promise;
  expect(entry.loads).toBeUndefined();
  expect(preview()).toEqual(before);
  await load();
  expect(entry.loads.values.size).toBe(3);
});
test("Daily discards late loads after cancellation or a ranking change", async () => {
  for (const abort of [true, false]) {
    const { entry, controller, load, preview } = await loadSample();
    const pending = load();
    if (abort) controller.abort();
    else entry.final = { ...entry.search.result };
    await pending;
    expect(entry.loads).toBeUndefined();
    expect(preview().recovery).not.toContain("high-load");
  }
});
test("Daily load groups keep their own denominator and average, and yield to broader counts", async () => {
  const { entry, dates, read, load, preview } = await loadSample();
  const extra = date(-2);
  entry.search.result.matches.push({ date: extra });
  entry.search.history.push(
    { date: extra, hrv: 100 },
    { date: date(-1), hrv: 50 },
  );
  entry.summaries.set(extra, [{ id: "run" }, { id: "swim" }]);
  read.mockResolvedValueOnce(
    new Map([
      ...dates.map((d) => [d, { name: "Typical load", estimated: false }]),
      [extra, { name: "Incomplete" }],
    ]),
  );
  await load();
  expect(preview().recovery).toStartWith("After typical-load days");
  expect(preview().recovery).toContain("3 of 3");
  expect(preview().averageHrv).toBe("+1 ms");
  entry.summaries.set(extra, [{ id: "run" }]);
  expect(preview().recovery).toStartWith(
    "After days with one recorded workout",
  );
  expect(preview().averageHrv).toBe("−11.8 ms");
});

test("Daily can show load with enough paired ratings even if HRV is missing", async () => {
  const { entry, dates, read, load, preview } = await loadSample();
  const scores = new Map();
  for (const date of dates) {
    scores.set(date, { rested: 4 });
    const next = new Date(date);
    next.setDate(next.getDate() + 1);
    scores.set(+next, { rested: 3 });
  }
  entry.personal = { result: entry.search.result, scores };
  entry.search.history = [];
  read.mockResolvedValueOnce(
    new Map(
      dates.map((date) => [date, { name: "Low load", estimated: false }]),
    ),
  );
  await load();
  expect(preview().recovery).toBe(
    "After low-load days, you felt less rested the next morning in 3 of 3 comparisons.",
  );
  expect(preview().averageHrv).toBeUndefined();
});

test("load membership and later HRV pairs survive missing next mornings", async () => {
  const { day, rank, controller } = sample();
  const entry = await rank();
  const matches = [8, 16, 24, 32, 40, 48, 56].map((ago) => ({
    date: shiftDay(day.date, -ago),
  }));
  const summaries = new Map(
    matches.map(({ date }, i) => [
      date,
      i < 2 ? [{ id: i }] : [{ id: i }, { id: i + 7 }],
    ]),
  );
  const count = (d) => workoutCountBand(summaries.get(d).length);
  const classify = async (dates) =>
    new Map(
      [...dates].map((d) => [d, { name: "High load", estimated: false }]),
    );
  entry.summaries = summaries;
  entry.search.result.matches = matches;
  const expected = matches
    .slice(0, 4)
    .map(({ date }) => localDay(new Date(date)));
  for (const available of [4, 3, 0]) {
    const history = matches.flatMap(({ date }, i) => {
      const rows = [{ date, hrv: 65 }];
      if (i < available) rows.push({ date: shiftDay(date, 1), hrv: 55 });
      if (i < 4)
        for (const h of [3, 7])
          rows.push({ date: shiftDay(date, h), hrv: i === 3 ? 80 : 55 });
      return rows;
    });
    entry.search.history = history;
    entry.loads = undefined;
    await dailyRecoveryLoads(entry, day.date, controller.signal, classify);
    const next = dailyReportContext(day, "0", null).context.nextMorning;
    expect(next.inRangeDays).toBe(7);
    const preview = dailyPreview(entry, day.date);
    if (available === 4) {
      expect(next.hrv.coverage).toMatchObject({ total: 4, possible: 7 });
      expect(preview.recovery).toContain("4 of 4");
    } else {
      expect(next.hrv).toBeNull();
      expect(preview.recovery).toBeFalsy();
      expect(preview.averageHrv).toBeUndefined();
    }
    const later = followUps(
      matches,
      history,
      day.date,
      new Map(),
      count,
      entry.loads?.values,
    );
    expect(later.summaries).toEqual(
      [3, 7].map((horizon) => ({
        horizon,
        group: "High load",
        possible: 7,
        observations: [
          {
            metric: "hrv",
            higher: 1,
            lower: 3,
            unchanged: 0,
            estimated: false,
          },
        ],
      })),
    );
    expect(later.sources).toEqual(
      [3, 7].map((horizon) => ({
        metric: "hrv",
        horizon,
        days: expected,
      })),
    );
  }
});

test("the local preview uses the same half-coverage threshold as the report for each measure", async () => {
  const { rank, day } = sample();
  const entry = await rank();
  const { result, history } = entry.search;
  const scores = new Map(
    history.map(({ date }, i) => [
      date,
      { energy: 3, motivation: 4, rested: i % 2 ? 2 : 4, soreness: 1 },
    ]),
  );
  entry.personal = { result, scores, incomplete: false };
  result.matches.push(...[-2, -4, -6].map((i) => ({ date: date(i) })));
  history.push(...[-2, -4, -6, -8].map((i) => ({ date: date(i), hrv: 55 })));
  const preview = () => dailyPreview(entry, day.date);
  expect(preview().recovery).toContain("3 of 3 comparisons with both measures");
  result.matches.push({ date: date(-8) });
  expect(preview().recovery).toBeFalsy();
  expect(preview().averageHrv).toBeUndefined();
  history.push({ date: date(-1), hrv: 55 });
  expect(preview().recovery).toContain("higher the next morning in 3 of 4");
  expect(preview().recovery).not.toContain("rested");
  scores.set(date(-4), scores.get(date(0)));
  scores.set(date(-3), scores.get(date(1)));
  history.pop();
  expect(preview().recovery).toContain(
    "less rested the next morning in 4 of 4",
  );
  expect(preview().recovery).not.toContain("HRV");
  expect(preview().averageHrv).toBeUndefined();
});

async function comparisonSample() {
  const { rank } = sample();
  const entry = await rank();
  const result = entry.search.result;
  const loads = new Map();
  entry.summaries = new Map();
  result.matches = [];
  entry.search.history = [];
  for (let i = 0; i < 10; i++) {
    const d = date(i * 2);
    result.matches.push({ date: d });
    const change = [-4, 2, 2, -5, -4, -1, 5, 4, 3, null][i];
    entry.search.history.push(
      { date: d, hrv: 60 },
      { date: date(i * 2 + 1), hrv: change === null ? null : 60 + change },
    );
    if (i >= 3) {
      entry.summaries.set(d, [{ id: String(i) }]);
      loads.set(d, {
        name: i < 6 ? "High load" : "Low load",
        estimated: i === 4 || i === 9,
      });
    }
  }
  const read = mock(async () => loads);
  const load = () =>
    dailyRecoveryLoads(entry, date(20), new AbortController().signal, read);
  const preview = () => dailyPreview(entry, date(20));
  return { entry, result, loads, read, load, preview };
}

test("Daily compares load with no recorded workout and exposes only paired dates across DST", async () => {
  const { entry, load, preview, read } = await comparisonSample();
  expect(preview().byLoad).toBeUndefined();
  await load();
  expect([...read.mock.calls[0][0]]).toEqual(
    [6, 8, 10, 12, 14, 16, 18].map(date),
  );
  const { byLoad, recovery } = preview();
  expect(recovery).toContain("one recorded workout");
  expect(
    byLoad.map((g) => [g.label, g.value, g.pairs.length, g.estimated]),
  ).toEqual([
    ["No workout recorded", "0 ms", 3, false],
    ["Low load", "+4 ms", 3, false],
    ["High load", "-3.3 ms", 3, true],
  ]);
  expect(byLoad[0].pairs.at(-1)).toEqual({
    date: date(0),
    followUp: date(1),
    before: 60,
    after: 56,
    estimated: false,
  });
  expect(byLoad[2].pairs[1].estimated).toBe(true);
  entry.search.history[0].hrv = 90;
  expect(preview().byLoad[0].startingHrv).toBe(70);
  expect(preview().byLoad[0].value).toBe("-10 ms");
  entry.final = { ...entry.search.result };
  expect(preview().byLoad).toBeUndefined();
});

test("Daily still compares two load bands when the workout count group is larger", async () => {
  const { entry, result, load, preview, read } = await comparisonSample();
  result.matches = result.matches.slice(3);
  await load();
  // A single three-date group can still qualify at another horizon.
  expect(read.mock.calls[0][3]).toBe(3);
  expect(preview().byLoad.map((g) => g.label)).toEqual([
    "Low load",
    "High load",
  ]);
  expect(preview().averageHrv).toBe("+0.3 ms");
  entry.summaries = null;
  expect(preview().byLoad).toBeUndefined();
});

test("Daily hides sparse groups, incomplete loads and unpaired days without assigning them to no workout", async () => {
  const { entry, loads, load, preview } = await comparisonSample();
  loads.set(date(6), { name: "Incomplete" });
  loads.set(date(12), { name: "Insufficient history" });
  await load();
  expect(preview().byLoad).toBeUndefined();
  expect(preview().recovery).toContain("one recorded workout");
  expect(entry.loads.values.size).toBe(7);
});

test("expanded load groups average both mornings from the same complete pairs before rounding", async () => {
  const { entry, load, preview } = await comparisonSample();
  const history = entry.search.history;
  // Include an unpaired morning that would distort the starting mean.
  history[18].hrv = 180;
  history[12].hrv = 61;
  history[13].hrv = 65;
  history[15].hrv = 63;
  history[17].hrv = 66;
  await load();
  const low = preview().byLoad.find((g) => g.name === "Low load");
  expect(low.pairs).toHaveLength(3);
  expect(low.startingHrv).toBe(60.3);
  expect(low.nextHrv).toBe(64.7);
  expect(low.value).toBe("+4.3 ms");
});

test("group details use individual historical baselines including on no-workout dates", async () => {
  const { result, load, preview, loads } = await comparisonSample();
  result.matches.forEach((m, i) => {
    m.hrvBaseline = i < 3 ? 50 : 60;
  });
  loads.get(date(6)).previousWeek = 321;
  await load();
  const groups = preview().byLoad;
  expect(groups[0].pairs.at(-1).relativeHrv).toEqual({
    baseline: 50,
    before: 20,
    after: 12,
  });
  expect(groups[2].pairs.at(-1).previousWeek).toBe(321);
});
test("the average change disclosure uses only the headline group with eligible baselines", async () => {
  const { result, load, preview } = await comparisonSample();
  result.matches.forEach((m, i) => {
    m.hrvBaseline = i < 3 ? 30 : i < 6 ? 60 : null;
  });
  await load();
  expect(preview().baseline).toEqual({
    count: 3,
    before: 0,
    after: expect.closeTo(-100 / 18),
  });
  expect(preview().nextVsPrior).toBeUndefined();
  result.matches[4].hrvBaseline = null;
  expect(preview().baseline).toBeUndefined();
  expect(preview().averageHrv).toBe("+0.3 ms");
});

test("the headline can show the next reading against the prior mean only for identical coverage", async () => {
  const { entry, preview } = await loadSample();
  for (const m of entry.search.result.matches) m.hrvBaseline = 50;
  expect(preview().nextVsPrior).toBe("+6%");
  expect(preview().averageHrv).toBe("+1 ms");
  entry.search.result.matches[0].hrvBaseline = null;
  expect(preview().nextVsPrior).toBeUndefined();
  expect(preview().averageHrv).toBe("+1 ms");
});

test("a partially unreadable check-in is retried without forcing another search", async () => {
  const { entry, controller } = await loadSample();
  const key = "dejavu.morning.v1." + localDay(new Date(date(0)));
  try {
    values.set(key, "corrupt");
    await dailyRecovery(entry, date(6), controller.signal);
    expect(entry.personal.incomplete).toBe(true);
    values.delete(key);
    await dailyRecovery(entry, date(6), controller.signal);
    expect(entry.personal.incomplete).toBe(false);
  } finally {
    values.delete(key);
  }
});

test("local context reuses Daily's rated subset and drops stale feedback and ranking", async () => {
  const { entry, load, context, read, score } = await trainingSample();
  await load();
  const first = context();
  expect(first.context).toMatchObject({
    version: 1,
    similarMornings: 3,
    recordedSessions: 4,
    coverage: { ratedSessions: 3 },
    training: {
      harderAndSatisfied: 2,
      coverage: { possible: null, total: 3 },
      sources: ["m1", "m1", "m2"],
    },
  });
  expect(first.localDates.get("m2")).toBe(date(2));
  expect(read).toHaveBeenCalledTimes(4);
  expect(score).toHaveBeenCalledTimes(1);
  await writeFeedback("a", null);
  expect(context().context.training).toBeNull();
  expect(context().context.coverage.ratedSessions).toBeNull();
  await load();
  entry.final = { matches: entry.search.result.matches.slice(1) };
  expect(context().context).toMatchObject({
    similarMornings: 2,
    recordedSessions: 2,
    training: null,
  });
  entry.final = { matches: [] };
  expect(context()).toBeNull();
});

test("local context keeps shared counts without identifiers, notes or dates", async () => {
  const { day, rank } = sample();
  Object.assign(day, { minutes: 420, hrv: 55, count: 10, partial: false });
  const entry = await rank();
  const scores = {
    rested: 4,
    energy: 2,
    motivation: 5,
    soreness: 3,
    note: "private",
  };
  entry.search.scoresToday = scores;
  entry.personal = {
    result: entry.search.result,
    scores: new Map(
      entry.search.history.map(({ date }, i) => [
        date,
        { ...scores, rested: i % 2 ? 2 : 4 },
      ]),
    ),
  };
  const week = {
    measured: 1,
    sessions: 2,
    points: 90,
    complete: false,
    estimated: false,
    note: "private",
  };
  expect(dailyReportContext(day, "old", week)).toBeNull();
  expect(dailyReportContext({ ...day }, "0", week)).toBeNull();
  const { context, localDates } = dailyReportContext(day, "0", week);
  expect(context.reference).toMatchObject({
    sleepMinutes: 420,
    hrvMs: 55,
    scoresOutOfFive: { rested: 4, energy: 2 },
    previousSevenDays: { complete: false, points: 90 },
  });
  expect(context.recordedSessions).toBeNull();
  const rested = context.nextMorning.ratings.find((r) => r.metric === "rested");
  expect(rested.withHrv.byChange.higher.worse).toBe(3);
  expect(rested.withHrv.coverage.total).toBe(3);
  expect(dailyPreview(entry, day.date).recovery).toContain("3 of 3");
  const json = JSON.stringify(context);
  expect(json).not.toMatch(/private|note|localDates/);
  for (const date of [...localDates.values(), day.date])
    expect(json).not.toContain(String(date));
  entry.summaries = new Map();
  expect(dailyReportContext(day, "0", week).context.recordedSessions).toBe(0);
});

test("the established trial and Daily agree on exact overlap and HRV coverage", async () => {
  const { reference, history, scores, matches, week } =
    fictionalProfile("established");
  const day = { ...reference, count: 4, partial: false };
  const result = { matches };
  const entry = await dailySearch(
    day,
    "0",
    new AbortController().signal,
    async () => ({
      history,
      result,
      scoresToday: scores.get(day.date),
    }),
  );
  entry.personal = { result, scores, incomplete: false };
  entry.summaries = new Map(
    matches.map(({ date }, i) => [date, [{ id: "private-" + i }]]),
  );
  const preview = dailyPreview(entry, day.date);
  expect(preview.recovery).toBe(
    "After days with one recorded workout, your HRV rose and you felt less rested in 3 of 6 comparisons with both measures.",
  );
  expect(preview.hrvPairCount).toBe(7);
  expect(preview.averageHrv).toBe("+1.6 ms");
  const { context } = dailyReportContext(day, "0", week);
  expect(context.nextMorning.group).toBe("1 workout");
  const rested = context.nextMorning.ratings.find((r) => r.metric === "rested");
  expect(rested.withHrv.byChange.higher.worse).toBe(3);
  expect(rested.withHrv.coverage.total).toBe(6);
  expect(rested.withHrv.relativeToPrior.coverage.total).toBe(5);
  expect(context.nextMorning.hrv.coverage.total).toBe(7);
  expect(JSON.stringify(context)).not.toContain("private-");
});

test("Daily settles the refined dates before outcomes and reuses them in Explore", async () => {
  const { run, day, controller } = sample();
  const entry = await run();
  const refined = {
    available: 6,
    matches: entry.search.result.matches.slice(1),
  };
  entry.search.refine = mock(async (_signal, includeTraining) => {
    expect(includeTraining).toBe(true);
    return refined;
  });
  const rank = () => finalizeRanking(entry, day, true, controller.signal);
  expect(await rank()).toBe(refined);
  expect(dailyPreview(await run(), day.date).headline).toBe(
    "2 similar mornings",
  );
  expect(await rank()).toBe(refined);
  expect(entry.search.refine).toHaveBeenCalledTimes(1);
});

test("sleep alone can refine, insufficient readings skip the extra pass", async () => {
  for (const sleepingCount of [2, 3]) {
    const { run, day, controller } = sample();
    const entry = await run();
    entry.search.refine = mock(async () => null);
    expect(
      await finalizeRanking(
        entry,
        { ...day, sleeping: 51, sleepingCount },
        false,
        controller.signal,
      ),
    ).toBe(entry.search.result);
    expect(entry.search.refine).toHaveBeenCalledTimes(
      sleepingCount === 3 ? 1 : 0,
    );
    if (sleepingCount === 3)
      expect(entry.search.refine.mock.calls[0][1]).toBe(false);
  }
});

test("cancellation leaves the ranking retryable, timeout freezes the initial dates", async () => {
  for (const cancel of [true, false]) {
    const { run, day, controller } = sample();
    const entry = await run();
    let finish;
    entry.search.refine = mock(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const pending = finalizeRanking(
      entry,
      day,
      true,
      controller.signal,
      cancel ? 6000 : 1,
    );
    if (cancel) controller.abort();
    const expected = cancel ? undefined : entry.search.result;
    expect(await pending).toBe(expected);
    expect(entry.search.refine.mock.calls[0][0].aborted).toBe(true);
    finish({ matches: [], available: 6 });
    await Promise.resolve();
    expect(entry.final).toBe(expected);
  }
});

test("a failed optional read retains the local report", async () => {
  const { run, day, controller } = sample();
  const entry = await run();
  entry.search.refine = async () => {
    throw Error("unavailable");
  };
  expect(await finalizeRanking(entry, day, true, controller.signal)).toBe(
    entry.search.result,
  );
  expect(dailyPreview(entry, day.date).headline).toBe("3 similar mornings");
});

test("late refinement cannot replace a ranking already selected for the report", async () => {
  const { run, day, controller } = sample();
  const entry = await run();
  entry.search.refine = async () => ({ available: 6, matches: [] });
  const pending = finalizeRanking(entry, day, true, controller.signal);
  entry.final = entry.search.result;
  expect(await pending).toBe(entry.search.result);
  expect(entry.final).toBe(entry.search.result);
});

test("local Daily compares durations even when no session was rated", async () => {
  const { run, day } = sample();
  const entry = await run();
  const rows = new Map();
  for (let i = -5; i < 5; i++) {
    const start = date(i) + 9 * 3600000;
    rows.set(date(i), [
      {
        id: String(i),
        activity: "Cycling",
        start,
        end: start + 3600000,
        seconds: i >= 0 && i % 2 === 0 ? 2400 : 3600,
      },
    ]);
  }
  entry.summaries = rows;
  expect(dailyPreview(entry, day.date).training).toContain(
    "40 min versus 60 min",
  );
});
