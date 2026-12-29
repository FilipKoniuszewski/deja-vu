import { loadResponse, personalPattern } from "../patterns";
import { test, expect } from "bun:test";
import { shiftDay } from "../../health/dayNavigation";
import { localDay } from "../../checkin/morning";
import { readYear, searchHints, yearMemory } from "../yearHistory";
import { enrich, localReport } from "../localReport";
import { personalBaseline } from "../personalBaseline";
import { readSources } from "../reportSources";
import { familiarDay, reportSections } from "../reportSections";
const ref = +new Date("2026-10-26T00:00:00");
const scores = { energy: 2, motivation: 3, rested: 3, soreness: 4 };
const hint = {
  question: "experience",
  previous: "Swimming",
  sport: "Cycling",
  metric: "energy",
  terms: [],
};
const signal = new AbortController().signal;
const day = (i) => shiftDay(ref, -i);
const iso = (t) => new Date(t).toISOString();
const hour = 3600000;
function session(i, activity = "Cycling") {
  const date = day(i);
  return {
    id: String(i),
    activity,
    date,
    start: date + 10 * hour,
    end: date + 11 * hour,
  };
}
function reads(i, edit = 0) {
  const time = iso(day(i) + 8 * hour);
  const recordedAt = iso(day(i) + 12 * hour);
  return {
    readMorning: async () => ({
      status: "saved",
      scores,
      note: "",
      recordedAt: time,
      updatedAt: time,
    }),
    readFeedback: async () => ({
      status: "saved",
      version: 2,
      recordedAt,
      updatedAt: edit ? iso(edit) : recordedAt,
      difficulty: "As expected",
      satisfaction: "Satisfied",
    }),
  };
}
test("a separate sport sequence works across DST, without a check-in, and never uses today or day 366", async () => {
  const summaries = new Map([
    [day(2), [session(2, "Swimming")]],
    [day(1), [session(1)]],
    [ref, [session(0)]],
    [day(366), [session(366, "Swimming")]],
    [day(365), [session(365)]],
  ]);
  const { memories, rated } = await readYear(
    ref,
    summaries,
    new Set(),
    hint,
    signal,
  );
  expect(rated).toHaveLength(0);
  expect(memories.map((m) => m.date)).toEqual([day(1)]);
  const text = "Today\n\n" + yearMemory(memories, []);
  expect(familiarDay(reportSections(text).sections[0].detail)).toBe(day(1));
});
test("day 365 is eligible once, later edits cannot affect ranking or count towards a baseline", async () => {
  const w = session(365);
  const args = [
    ref,
    new Map([[w.date, [w, w]]]),
    new Set([w.date]),
    hint,
    signal,
  ];
  const before = await readYear(...args, reads(365));
  const after = await readYear(...args, reads(365, ref));
  expect(before.rated).toHaveLength(1);
  expect(after.rated).toHaveLength(0);
  expect(after.memories).toEqual(before.memories);
  expect(before.memories).toHaveLength(1);
  expect(
    (await readYear(...args.slice(0, 4), AbortSignal.abort(), reads(365)))
      .memories,
  ).toEqual([]);
});
test("no unrelated score-only memory or fabricated terms, recovery stays intact", async () => {
  const h = searchHints(
    { ...hint, sport: "none", terms: ["kajaku", "kajaku", "injury"] },
    "Na kajaku",
    scores,
  );
  expect(h.terms).toEqual(["kajaku"]);
  expect(
    (await readYear(ref, new Map(), new Set([day(10)]), h, signal, reads(10)))
      .memories,
  ).toEqual([]);
  expect(
    searchHints({ ...hint, question: "recovery" }, "HRV", scores),
  ).toBeUndefined();
  expect(
    searchHints({ ...hint, sport: "fake" }, "run", scores),
  ).toBeUndefined();
  expect(
    searchHints(hint, "run", { ...scores, energy: 3 }).metric,
  ).toBeUndefined();
});
const rated = Array.from({ length: 6 }, (_, i) => ({
  ...session(i + 1),
  scores: { ...scores, energy: i < 3 ? 2 : 3 },
  rating: {
    difficulty: i === 0 ? "Harder than expected" : "As expected",
    satisfaction: "Satisfied",
  },
}));
const loads = async () =>
  rated.map((w) => ({ ...w, seconds: 3599, mean: 3, estimated: false }));
test("two disjoint, comparable, independently supported groups keep their date links", async () => {
  const result = await personalBaseline(rated, hint, loads);
  expect(result.body).toContain("1 of 3");
  expect(result.body).toContain("0 of 3");
  expect(result.body).toContain("30–59");
  const draft = enrich(
    { text: "Today\n\nNo comparison" },
    true,
    [],
    hint,
    { memories: [] },
    result,
  );
  expect(
    readSources(JSON.stringify(draft.sources), localDay(new Date(ref))),
  ).toEqual({ Training: result.sources });
  expect(result.sources.map((s) => s.days.length)).toEqual([3, 3]);
  expect(
    (
      await personalBaseline(
        rated,
        { ...hint, question: "satisfaction" },
        loads,
      )
    ).body,
  ).toContain("satisfied with 3 of 3");
});
test("no HR lookup for tiny samples, no mixing sport, duration, intensity or uncertain loads", async () => {
  let called = false;
  const read = async () => {
    called = true;
    return [];
  };
  await personalBaseline(rated.slice(1), hint, read);
  await personalBaseline(
    rated.map((w, i) => (i < 3 ? { ...w, date: day(1) } : w)),
    hint,
    read,
  );
  expect(called).toBe(false);
  for (const change of [
    { mean: 4 },
    { mean: undefined },
    { estimated: true },
    { activity: "Swimming" },
    { seconds: 3600 },
    { seconds: undefined },
    { start: 0 },
  ]) {
    const records = await loads();
    Object.assign(records[0], change);
    expect(
      await personalBaseline(rated, hint, async () => records),
    ).toBeUndefined();
  }
});
test("a repeated date loses only to equally strong or better evidence, with recovery preserved", () => {
  const a = { date: day(1), rank: 2, body: "A" },
    b = { date: day(2), rank: 2, body: "B" };
  const draft = { text: "Today\n\nRecovery\nKept\n\n" + yearMemory([a], []) };
  const pick = (other) =>
    enrich(draft, false, [draft], hint, { memories: [a, other] });
  expect(pick(b).text).toContain("Recovery\nKept");
  expect(pick(b).text.endsWith("\nB")).toBe(true);
  expect(pick({ ...b, rank: 1 })).toBe(draft);
});

test("two generic words cannot create a comparison, Polish inflections can ground a topic without quoting a note", async () => {
  const get = async (note, previous, terms) => {
    const r = reads(4);
    const morning = await r.readMorning();
    const h = searchHints(
      { ...hint, sport: "none", metric: "none", terms },
      note,
      scores,
    );
    return (
      await readYear(ref, new Map(), new Set([day(4)]), h, signal, {
        ...r,
        readMorning: async () => ({ ...morning, note: previous }),
      })
    ).memories;
  };
  expect(
    await get("dzisiaj chyba", "dzisiaj chyba", ["dzisiaj", "chyba"]),
  ).toEqual([]);
  const [memory] = await get(
    "Bolą barki przed rowerem",
    "Bez bólu barków na rowerze",
    ["barki", "rowerem"],
  );
  expect(memory.body).toContain("shoulder");
  expect(memory.body).toContain("cycling");
  expect(memory.body).not.toContain("bark");
});

test("a limited top-20 result can use an older sequence without changing the context or needing a check-in on that date", async () => {
  const snapshot = {
    day: { date: ref },
    entry: {
      search: { scoresToday: scores, priorMornings: new Set() },
      summaries: new Map([
        [day(231), [session(231, "Swimming")]],
        [day(230), [session(230)]],
      ]),
    },
  };
  const draft = {
    text: "Today.\n\nNo close comparison stood out among 20 similar mornings.",
  };
  const build = (raw, recent = []) =>
    localReport(
      snapshot,
      raw,
      draft,
      "Yesterday I swam. Cycling today.",
      signal,
      async () => recent,
    );
  const raw = { limited: true, search: hint };
  const report = await build(raw);
  expect(report.text).toContain("Today.\n\nSomething familiar");
  expect(report.text).toContain("swimming the day before");
  expect(report.text).toContain("cycling that day");
  expect(await build(raw, [report])).toEqual({
    ...draft,
    skipped: ["familiar"],
  });
  expect(await build({ limited: true })).toBe(draft);
});

test("two weeks of reports rotate distinct facts rather than relabelling the same story with a new date", () => {
  const memories = Array.from({ length: 12 }, (_, i) => ({
    date: day(40 + i),
    rank: 2,
    body: "Shared topic " + Math.floor(i / 2),
  }));
  const reports = [];
  for (let i = 0; i < 14; i++) {
    const recent = reports.slice(-5);
    const next = yearMemory(memories, recent);
    const report = "Today\n\n" + next;
    const section = reportSections(report).sections[0];
    expect(
      recent.some(
        (r) => reportSections(r.text).sections[0].body === section.body,
      ),
    ).toBe(false);
    expect(section.title).toBe("Something familiar");
    reports.push({ text: report });
  }
  expect(yearMemory(memories.slice(0, 2), reports.slice(0, 1))).toBeUndefined();
});

test("a dated local memory can accompany both useful sections without losing their links", () => {
  const draft = {
    text: "Today\n\nTraining\nRated rides.\n\nRecovery\nPaired readings.",
    sources: { Training: [{ metric: "training", days: ["2026-03-01"] }] },
  };
  const year = {
    memories: [{ date: day(4), rank: 2, body: "Shared sequence." }],
  };
  const result = enrich(draft, false, [], hint, year);
  expect(result.text).toContain(draft.text + "\n\nSomething familiar");
  expect(result.sources).toEqual(draft.sources);
  expect(enrich(result, false, [], hint, year)).toBe(result);
});

const reading = (i, hrv) => ({ date: day(i), hrv, partial: false, count: 1 });
test("patterns count mornings with notes separately from scores and require yesterday's sport", async () => {
  const summaries = new Map([[day(1), [session(1, "Swimming")]]]);
  const dates = [3, 6, 9, 12, 15, 45];
  for (const i of dates)
    summaries.set(day(i + 1), [session(i + 1, "Swimming")]);
  const entries = new Map(
    dates.map((i) => [
      localDay(new Date(day(i))),
      {
        status: "saved",
        scores,
        note: i === 12 ? "" : i === 15 ? "legs" : "Barki",
        recordedAt: iso(day(i) + 8 * hour),
        updatedAt: iso(day(i) + 8 * hour),
      },
    ]),
  );
  const h = { ...hint, terms: ["barki"] };
  const year = await readYear(
    ref,
    summaries,
    new Set(dates.map(day)),
    h,
    signal,
    { readMorning: async (key) => entries.get(key) },
  );
  const p = personalPattern(reading(0, 55), [], year, h);
  expect(p.body).toContain("3 of 4 morning notes");
  expect(p.sources[0].days.length).toBe(4);
  expect(
    personalPattern(
      reading(0, 55),
      [],
      { ...year, previousConfirmed: false },
      h,
    ),
  ).toBeUndefined();
  expect(
    readSources(
      JSON.stringify({ Training: p.sources }),
      localDay(new Date(ref)),
    ).Training,
  ).toEqual(p.sources);
});
test("contrast requires prior readings at each date, and counts days separately from sessions", () => {
  const history = Array.from({ length: 60 }, (_, i) =>
    reading(i + 1, [4, 8, 12].includes(i + 1) ? 65 : 50),
  );
  const year = {
    rated: [4, 8, 12, 12].map((i) => ({
      ...session(i),
      scores,
      rating: { satisfaction: "Satisfied" },
    })),
  };
  const report = personalPattern(reading(0, 65), history, year, hint);
  expect(report.body).toContain("3 earlier mornings");
  expect(report.body).toContain("4 of 4");
  expect(
    personalPattern(reading(0, 65), history.slice(0, 24), year, hint),
  ).toBeUndefined();
  expect(personalPattern(reading(0, 50), history, year, hint)).toBeUndefined();
});
test("same-weekday loads use disjoint windows and exact day-three HRV pairs", () => {
  const week = { points: 100, complete: true, estimated: false };
  const records = [8, 15, 22, 29].map((i, n) => ({
    ...session(i),
    points: [90, 100, 110, 111][n],
    estimated: false,
  }));
  const history = [7, 14, 21, 28].flatMap((i) => [
    reading(i, 50),
    reading(i - 3, i === 7 ? 48 : 53),
  ]);
  const result = loadResponse(ref, week, history, records);
  expect(result.body).toContain("2 of 3 paired");
  expect(
    readSources(
      JSON.stringify({ Recovery: result.sources }),
      localDay(new Date(ref)),
    ).Recovery,
  ).toEqual(result.sources);
  expect(loadResponse(ref, week, history.slice(1), records)).toBeUndefined();
  expect(
    loadResponse(ref, { ...week, estimated: true }, history, records),
  ).toBeUndefined();
  expect(loadResponse(ref, week, history, records.slice(1))).toBeUndefined();
  const report = enrich(
    { text: "Today\n\nNo comparison" },
    true,
    [],
    hint,
    { memories: [] },
    undefined,
    result,
  );
  expect(report.text).toContain("Recovery\n3 days later · ");
  expect(report.sources.Recovery).toEqual(result.sources);
});
test("yesterday's report and workout notes only enrich an independently selected day", () => {
  const memory = {
    date: day(1),
    rank: 2,
    body: "Both notes mention motivation.",
    shared: ["motivation"],
  };
  const w = {
    ...session(1),
    topics: ["legs"],
    rating: { difficulty: "As expected", satisfaction: "Satisfied" },
  };
  const yesterday = {
    date: day(1),
    text: "You mentioned motivation.",
    savedAt: w.start - 1,
  };
  const report = yearMemory([memory], [], [w], yesterday);
  expect(report).toContain("post-workout note");
  expect(report).toContain("after yesterday’s report");
  expect(
    yearMemory([memory], [], [w], { ...yesterday, savedAt: w.start }),
  ).not.toContain("yesterday");
  expect(yearMemory([memory], [], [w, w], yesterday)).not.toContain(
    "Satisfied",
  );
  expect(
    yearMemory([{ ...memory, date: day(5) }], [{ text: "Today\n\n" + report }]),
  ).toBeUndefined();
});

test("an explicit load question selects day three but a generic recovery question does not", async () => {
  const snapshot = {
    day: { date: ref },
    week: { points: 100, complete: true, estimated: false },
    entry: {
      summaries: new Map(),
      search: {
        scoresToday: scores,
        loads: [8, 15, 22].map((i) => ({
          ...session(i),
          points: 100,
          estimated: false,
        })),
        history: [7, 14, 21].flatMap((i) => [
          reading(i, 50),
          reading(i - 3, 53),
        ]),
      },
    },
  };
  const draft = {
    text: "Today\n\nTraining\nRated rides.\n\nRecovery\nNext day.",
  };
  const get = (note, question = "recovery") =>
    localReport(
      snapshot,
      { search: { ...hint, question } },
      draft,
      note,
      signal,
      async () => [],
    );
  expect(await get("What about my HRV?")).toBe(draft);
  const result = await get(
    "HRV po 3 dniach po podobnym obciążeniu?",
    "loadHrv3",
  );
  expect(result.text).toContain(
    "Training\nRated rides.\n\nRecovery\n3 days later",
  );
  expect(result.sources.Recovery[0].metric).toBe("load");
  expect(await get("HRV po tygodniu od obciążenia?", "loadHrv7")).toBe(draft);
  snapshot.entry.search.loads.push({
    ...session(29),
    points: 100,
    estimated: false,
  });
  snapshot.entry.search.history.push(reading(28, 60));
  for (const note of [
    "HRV po 7 dniach po podobnym obciążeniu?",
    "HRV seven days after a similar load?",
    "Co z HRV tydzień po takim obciążeniu?",
    "Nie po 3 dniach, tylko po 7 dniach od obciążenia — jak wyglądało HRV?",
  ]) {
    expect((await get(note, "loadHrv7")).sources.Recovery[0].horizon).toBe(7);
  }
  expect(await get("HRV and training load over the last 7 days?")).toBe(draft);
  expect(
    await get("Nie pytam o HRV po 7 dniach od obciążenia. Jak spałem?"),
  ).toBe(draft);
  expect(await get("", "loadHrv7")).toBe(draft);
  expect(await get("HRV po 7 dniach od obciążenia?", "loadHrv4")).toBe(draft);
  expect(await get("HRV po 7 dniach od obciążenia?", "none")).toBe(draft);
});

test("repeat diagnostics cover suppressed recovery and displaced familiar sections", () => {
  const response = { body: "Matched loads.", sources: [] };
  const year = { memories: [] };
  const text =
    "Today\n\n" + yearMemory([{ date: day(4), rank: 2, body: "Shared." }], []);
  const first = enrich(
    { text },
    false,
    [{ text }],
    hint,
    year,
    undefined,
    response,
  );
  expect(first.skipped).toEqual(["familiar"]);
  expect(first.text).toContain("Recovery");
  const next = enrich(
    { text },
    false,
    [first],
    hint,
    year,
    undefined,
    response,
  );
  expect(next.skipped).toEqual(["recovery"]);
  expect(next.text).toBe(text);
});

test("a specific topic omitted from the search hints can support a dated local alternative with a separate rating", async () => {
  const raw = { ...hint, previous: "none", sport: "none", terms: ["dzisiaj"] };
  const h = searchHints(raw, "Dzisiaj bolą mnie barki", scores);
  const r = reads(4),
    morning = await r.readMorning();
  const get = async (note, updatedAt = morning.updatedAt) =>
    readYear(
      ref,
      new Map([[day(4), [session(4)]]]),
      new Set([day(4)]),
      h,
      signal,
      { ...r, readMorning: async () => ({ ...morning, note, updatedAt }) },
    );
  const year = await get("Bez bólu barków");
  const draft = {
    text: "Today\n\nTraining\nRated rides.\n\nRecovery\nPaired readings.",
  };
  const result = enrich(draft, false, [], h, year);
  expect(result.text).toContain(draft.text + "\n\nSomething familiar");
  expect(result.text).toContain("Both morning notes mention shoulders.");
  expect(result.text).toContain("As expected");
  expect(result.text).toContain("Satisfied");
  expect(result.text).not.toContain("pain");
  expect(result.text).not.toContain("bark");
  expect(familiarDay(reportSections(result.text).sections.at(-1).detail)).toBe(
    day(4),
  );
  expect((await get("Dzisiaj rower")).memories).toEqual([]);
  expect((await get("Bez bólu barków", iso(ref))).memories).toEqual([]);
  expect(enrich(draft, false, [result], h, year).text).toBe(draft.text);
});

test("rating availability never selects an earlier day or turns one rating into a whole day's outcome", () => {
  const a = { date: day(4), rank: 2, body: "Both morning notes mention legs." };
  const b = {
    date: day(6),
    rank: 2,
    body: "Both morning notes mention shoulders.",
  };
  const w = {
    ...session(6),
    rating: { difficulty: "As expected", satisfaction: "Satisfied" },
  };
  const first = yearMemory([a, b], [], [w]);
  expect(first).toContain(a.body);
  expect(first).not.toContain("Satisfied");
  const second = yearMemory([a, b], [{ text: "Today\n\n" + first }], [w]);
  expect(second).toContain("You rated one cycling session");
  expect(
    yearMemory([{ ...b, date: day(10) }], [{ text: "Today\n\n" + second }]),
  ).toBeUndefined();
  expect(yearMemory([b], [], [w, { ...w, id: "other" }])).not.toContain(
    "Satisfied",
  );
});

test("local memory matrix covers bilingual topics, negation, missing ratings and weak overlaps", async () => {
  const cases = [
    ["Stres przed startem", "Race stress", "stress"],
    ["Tired legs today", "Ciężkie nogi", "legs"],
    ["Bez bólu kolana", "Knees feel sore", "knees"],
    ["Boli mnie bark", "Stiff shoulders", "shoulders"],
    ["A ride after work", "Easy ride", null],
    ["Dziś rower", "Dziś rower", null],
    ["Legs feel heavy", "My shoulders feel fine", null],
    ["Knees", "", null],
  ];
  for (const [current, earlier, topic] of cases) {
    const h = searchHints(
      { ...hint, terms: [], sport: "none", previous: "none" },
      current,
      scores,
    );
    const morning = await reads(8).readMorning();
    const year = await readYear(ref, new Map(), new Set([day(8)]), h, signal, {
      readMorning: async () => ({ ...morning, note: earlier }),
      readFeedback: async () => {
        throw Error("No workout to rate");
      },
    });
    const text = yearMemory(year.memories, [], year.rated);
    if (!topic) expect(text).toBeUndefined();
    else {
      expect(text).toContain("Both morning notes mention " + topic + ".");
      expect(text).not.toMatch(/you rated|pain|sore knees|session/i);
      expect(text).toContain("Both mornings had low energy.");
    }
  }
});

test("a dated memory adds only the exact following check-in after selection", async () => {
  const summaries = new Map([[day(2), [session(2)]]]);
  const year = await readYear(
    ref,
    summaries,
    new Set([day(2), day(1), ref]),
    hint,
    signal,
    {
      ...reads(2),
      readMorning: async (key) =>
        reads(key === localDay(new Date(day(2))) ? 2 : 1).readMorning(),
    },
  );
  const show = () =>
    yearMemory(year.memories, [], year.rated, undefined, year.mornings);
  expect(show()).toContain(
    "The next morning you rated energy 2/5 and feeling rested 3/5.",
  );
  expect(year.mornings.has(ref)).toBe(false);
  year.mornings.delete(day(1));
  expect(show()).not.toContain("next morning");
  expect(show()).toContain("As expected");
});

test("one memory counts eligible ratings and only one following morning across sessions", async () => {
  const first = session(2);
  const second = {
    ...first,
    id: "evening",
    start: day(2) + 18 * hour,
    end: day(2) + 19 * hour,
  };
  const year = await readYear(
    ref,
    new Map([[day(2), [first, first, second, { ...second, id: "edited" }]]]),
    new Set([day(2), day(1)]),
    hint,
    signal,
    {
      readMorning: async (key) =>
        reads(key === localDay(new Date(day(2))) ? 2 : 1).readMorning(),
      readFeedback: async (id) =>
        id === first.id
          ? reads(2).readFeedback()
          : {
              ...(await reads(2).readFeedback()),
              recordedAt: iso(second.end),
              updatedAt: iso(id === "edited" ? ref : second.end),
              difficulty: "Harder than expected",
              note: "Private detail",
            },
    },
  );
  const show = () =>
    yearMemory(year.memories, [], year.rated, undefined, year.mornings);
  const memory = show();
  expect(memory).toContain(
    "You rated 2 cycling sessions (1 as expected, 1 harder than expected).",
  );
  expect(memory.match(/The next morning/g)).toHaveLength(1);
  expect(memory).not.toMatch(/Private detail|Satisfied|yesterday/);
  expect(
    yearMemory(
      [{ ...year.memories[0], date: day(7) }],
      [{ text: "Today\n\n" + memory }],
    ),
  ).toBeUndefined();
  // A later edit cannot move the original check-in past an overnight workout.
  year.rated[1].end = year.mornings.get(day(1)).at;
  year.mornings.get(day(1)).updatedAt = day(1) + 9 * hour;
  expect(show()).not.toContain("next morning");
  year.rated[1].activity = "Running";
  year.rated[1].rating.difficulty = "As expected";
  expect(show()).toContain("You rated 2 sessions (2 as expected).");
});

test("day seven uses completed pairs and counts intervening recorded sessions", () => {
  const week = { points: 100, complete: true, estimated: false };
  const records = [8, 15, 22, 29].map((i) => ({
    ...session(i),
    points: 100,
    estimated: false,
  }));
  const history = [0, 7, 14, 21, 28].map((i) => reading(i, 80 - i));
  const result = loadResponse(ref, week, history, records, 7);
  expect(result.body).toContain("3 of 3 paired");
  expect(result.body).toContain("3 workouts");
  expect(result.sources[0].days).toHaveLength(3);
  expect(
    readSources(
      JSON.stringify({ Recovery: result.sources }),
      localDay(new Date(ref)),
    ).Recovery,
  ).toEqual(result.sources);
  expect(loadResponse(ref, week, history.slice(2), records, 7)).toBeUndefined();
});

function consecutiveDays() {
  const records = new Map(),
    mornings = new Map();
  for (const n of [1, 2, 4, 5, 8, 12, 13, 16, 20, 21, 24])
    records.set(day(n), [session(n)]);
  const entry = (i, energy) => ({
    scores: { ...scores, energy },
    at: day(i) + 8 * hour,
    updatedAt: day(i) + 8 * hour,
  });
  for (const n of [4, 8, 12, 16, 20, 24]) {
    mornings.set(day(n), entry(n, 4));
    mornings.set(day(n - 1), entry(n - 1, n % 8 ? 2 : 4));
  }
  return { records, mornings, entry };
}

test("both check-ins must still precede the first workout after edits", async () => {
  const { sequenceRecovery } = await import("../sequenceRecovery");
  const { records, mornings } = consecutiveDays();
  records.set(day(3), [session(3)]);
  for (const i of [4, 3]) {
    const checkIn = await reads(i).readMorning();
    checkIn.scores = mornings.get(day(i)).scores;
    const get = async (edit) => {
      const year = await readYear(
        ref,
        records,
        new Set([day(i)]),
        hint,
        signal,
        {
          ...reads(i),
          readMorning: async () => ({ ...checkIn, updatedAt: iso(edit) }),
        },
      );
      return sequenceRecovery(
        ref,
        records,
        new Map([...mornings, ...year.mornings]),
      );
    };
    expect(await get(session(i).start - 1)).toBeDefined();
    expect(await get(session(i).start)).toBeUndefined();
    expect(await get(session(i).end + 1)).toBeUndefined();
  }
});

test("energy after consecutive days uses separate dates and needs today's context", async () => {
  const { sequenceRecovery } = await import("../sequenceRecovery");
  const { records, mornings, entry } = consecutiveDays();
  const get = () => sequenceRecovery(ref, records, mornings);
  const result = get();
  expect(result.body).toContain("3 of 3");
  expect(result.body).toContain("held steady or rose in all 3");
  expect(
    readSources(
      JSON.stringify({ Recovery: result.sources }),
      localDay(new Date(ref)),
    ).Recovery,
  ).toEqual(result.sources);
  const draft = enrich(
    { text: "Today" },
    false,
    [],
    hint,
    { memories: [] },
    undefined,
    result,
  );
  expect(draft.text).toContain("Recovery\nAfter consecutive");
  expect(draft.text).not.toContain("3 days later");
  mornings.set(day(4), {
    ...entry(4, 4),
    at: day(4) + 12 * hour,
    updatedAt: day(4) + 12 * hour,
  });
  expect(get()).toBeUndefined();
  mornings.set(day(4), entry(4, 4));
  records.delete(day(2));
  expect(get()).toBeUndefined();
});

test("a personal contrast outranks a raw count while equal rates need a direct question", async () => {
  const equal = rated.map((w) => ({
    ...w,
    rating: { ...w.rating, difficulty: "As expected" },
  }));
  expect(await personalBaseline(equal, hint, loads)).toBeUndefined();
  expect(
    await personalBaseline(equal, { ...hint, question: "difficulty" }, loads),
  ).toBeDefined();
  const baseline = await personalBaseline(rated, hint, loads);
  const draft = { text: "Today\n\nTraining\nYou rated three rides." };
  expect(
    enrich(draft, false, [], hint, { memories: [] }, baseline).text,
  ).toContain("on other rated mornings");
});
