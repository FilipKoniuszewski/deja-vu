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
    enrich(draft, false, [draft.text], hint, { memories: [a, other] });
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
  expect(await build(raw, [report.text])).toEqual({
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
      recent.some((r) => reportSections(r).sections[0].body === section.body),
    ).toBe(false);
    expect(section.title).toBe("Something familiar");
    reports.push(report);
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
