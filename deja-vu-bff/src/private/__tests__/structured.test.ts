import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { cases, facts } from "./fixtures/verification";
import {
  writePrompt,
  draftEvidence,
  verifyPrompt,
  decisions,
  numberSentences,
  selectSentences,
  sectionDecisions,
  numericCheck,
} from "../structured";
import { metrics, requestReport } from "../../openai";

const e = facts("twoSessions", true, true);
const draft = {
  training: [],
  familiar: [],
  context: ["You noted that recovery felt slow."],
  recovery: [
    "Your HRV rose on 3 of 6 paired mornings after single-workout days.",
    "Your HRV fell on 2 of 6 paired mornings after single-workout days.",
  ],
};
const items = numberSentences(JSON.stringify(draft))!;
const ok = { verdict: "supported", reason: "none" } as const;
const bad = { verdict: "contradicted", reason: "incorrect_direction" } as const;

test("both stages send strict schemas and keep internal prompt versions off the wire", async () => {
  for (const prompt of [writePrompt(e), verifyPrompt(e, items)]) {
    await requestReport(
      async (_, init) => {
        const payload = JSON.parse(String(init.body));
        expect(payload.text.format).toMatchObject({
          type: "json_schema",
          strict: true,
          schema: { additionalProperties: false },
        });
        expect(payload).not.toHaveProperty("promptVersion");
        expect(payload.store).toBe(false);
        return new Response();
      },
      "fictional",
      prompt,
    );
  }
  expect(verifyPrompt(e, items).format.schema).toMatchObject({
    properties: {
      sentences: { required: ["s1", "s2", "s3"], additionalProperties: false },
    },
  });
});
test("malformed drafts and partial or contradictory verdict maps fail closed", () => {
  for (const value of [
    null,
    { ...draft, context: [] },
    { ...draft, extra: [] },
    { ...draft, recovery: Array(8).fill("a") },
    { ...draft, context: ["a\nb"] },
  ])
    expect(numberSentences(JSON.stringify(value))).toBeNull();
  const parse = (sentences: object) =>
    decisions(JSON.stringify({ sentences }), items);
  const valid = { s1: ok, s2: bad, s3: ok };
  expect(parse(valid)).toEqual(valid);
  for (const invalid of [
    { s1: ok },
    { ...valid, s4: ok },
    { ...valid, s1: { ...ok, reason: "advice" } },
    { ...valid, s2: { ...bad, reason: "none" } },
    { ...valid, s1: { ...ok, explanation: "private" } },
    { ...valid, s3: { ...ok, verdict: "maybe" } },
  ])
    expect(parse(invalid)).toBeNull();
});
test("remove only failed sentences, avoid dangling references and retain both sections", () => {
  const result = selectSentences(items, { s1: ok, s2: bad, s3: ok }, e);
  expect(result?.kept).toEqual({
    ...draft,
    recovery: draft.recovery.slice(1),
  });
  expect(result?.usable).toBe(true);
  expect(selectSentences(items, { s1: bad, s2: ok, s3: ok }, e)?.usable).toBe(
    false,
  );
  const dependent = items.map((s) =>
    s.id === "s3" ? { ...s, text: "This felt good." } : s,
  );
  expect(
    selectSentences(dependent, { s1: ok, s2: bad, s3: ok }, e)?.usable,
  ).toBe(false);
  for (const text of [
    "You slept 1 h 17 min.",
    "Your HRV was 64 bpm.",
    "You scored 97%.",
  ])
    expect(numericCheck({ ...items[0], text }, e)).toBe(false);
  expect(
    numericCheck({ ...items[0], text: "You slept for 365 minutes." }, e),
  ).toBe(true);
});

test("replay saved paired verification decisions against labels and Sol outputs", () => {
  const rows = readFileSync(
    new URL(
      "../../../../doc/experiments/ai/verification-2026-12-18.jsonl",
      import.meta.url,
    ),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  expect(rows.length).toBe(24);
  for (const [index, c] of cases.entries()) {
    const labels = [...c.today, ...c.history].map((t) => t[1]);
    const attempts = rows.filter((r) => r.index === index);
    expect(attempts.length).toBe(2);
    for (const row of attempts)
      expect(
        labels.map((_, i) => row.result["s" + (i + 1)].verdict === "supported"),
      ).toEqual(labels);
  }
  for (const row of rows.filter((r) => r.version === "C-prose-2")) {
    const c = cases[row.index % 6];
    const evidence = facts(c.name, c.notes, c.recovery);
    const checked = rows.find(
      (r) => r.index === row.index && r.model.includes("mini"),
    );
    const results = decisions(
      JSON.stringify({ sentences: checked.result }),
      row.result,
    )!;
    // Replay the archived two-section contract with its original, pooled
    // historical facts. The live schema no longer accepts this grouping.
    const bucket = (s: string) =>
      s === "today" || s === "context"
        ? ("context" as const)
        : ("training" as const);
    const pooled = new Map(
      [...evidence].map(([id, f]) => [
        id,
        { ...f, section: bucket(f.section) },
      ]),
    );
    const selected = selectSentences(
      row.result.map((s: { id: string; section: string; text: string }) => ({
        ...s,
        section: bucket(s.section),
      })),
      results,
      pooled,
    );
    expect(selected?.removed).toEqual([]);
    expect(selected?.usable).toBe(true);
  }
  for (const row of rows)
    expect(
      metrics(
        {
          input_tokens: row.usage.input,
          output_tokens: row.usage.output,
          input_tokens_details: { cached_tokens: row.usage.cached },
        },
        row.model,
      ).estimatedUsd,
    ).toBeCloseTo(row.usage.estimatedUsd, 10);
});

test("each section needs its own evidence even when the verifier accepts every sentence", () => {
  const draft = numberSentences(
    JSON.stringify({
      context: ["You slept 6 h 5 min."],
      training: ["You rated 5 of 8 hard workouts harder than expected."],
      recovery: ["Your HRV rose on 5 of 8 paired mornings."],
      familiar: ["You noted fatigue before cycling."],
    }),
  )!;
  const selected = selectSentences(
    draft,
    { s1: ok, s2: ok, s3: ok, s4: ok },
    e,
  );
  expect(selected?.kept.training).toHaveLength(1);
  expect(selected?.kept.recovery).toEqual([]);
  expect(selected?.kept.familiar).toEqual([]);
  expect(selected?.usable).toBe(true);
  expect(JSON.parse(writePrompt(e).input)).not.toHaveProperty("m1.c1");
  expect(
    numberSentences(
      JSON.stringify({
        context: ["Today."],
        training: [],
        recovery: [],
        familiar: [],
      }),
    ),
  ).toBeNull();
});

test("a sparse report can use one matched day without claiming a pattern", () => {
  const sparse = facts("oneMemory", true);
  expect(sparse.get("m1.c1")?.section).toBe("familiar");
  expect(sparse.get("m1.w1")?.section).toBe("familiar");
  const items = numberSentences(
    JSON.stringify({
      context: ["You slept 6 h 5 min."],
      training: [],
      recovery: [],
      familiar: ["On one earlier day you recorded a ride."],
    }),
  )!;
  expect(selectSentences(items, { s1: ok, s2: ok }, sparse)?.usable).toBe(true);
});

test("the selected training question determines which counts can support the answer", () => {
  const prompt = writePrompt(e);
  expect(JSON.parse(prompt.input).satisfaction.fact).toBe(
    "Across 7 similar mornings, you were satisfied with 4 of 8 rated workouts with a high average HR zone.",
  );
  expect(prompt.format.schema).toMatchObject({
    properties: {
      focus: {
        enum: expect.arrayContaining(["satisfaction", "difficulty", "rise"]),
      },
    },
  });
  const body = {
    context: draft.context,
    focus: "satisfaction",
    observation: [
      "You were satisfied with 4 of 8 rated hard workouts across 7 days.",
    ],
    familiar: [],
  };
  const parse = (patch: object) =>
    draftEvidence(JSON.stringify({ ...body, ...patch }), e);
  const selected = parse({})!;
  expect(selected.items[1].section).toBe("training");
  expect(numericCheck(selected.items[1], selected.facts)).toBe(true);
  for (const id of ["difficulty", "overlap", "rise"])
    expect(selected.facts.has(id)).toBe(false);
  expect(
    numericCheck(
      {
        ...selected.items[1],
        text: "You were satisfied with 5 of 8 rated hard workouts.",
      },
      selected.facts,
    ),
  ).toBe(false);
  for (const focus of [
    "overlap",
    "matches",
    "currentNote",
    "familiar",
    "unknown",
  ])
    expect(parse({ focus })).toBeNull();
  expect(parse({ observation: [] })).toBeNull();
  expect(parse({ familiar: ["A ride."] })).toBeNull();
  expect(parse({ recovery: draft.recovery })).toBeNull();
  expect(parse({ observation: draft.recovery })).toBeNull();
  const joint = parse({
    focus: "difficulty",
    observation: [
      "You found 5 of 8 hard workouts harder than expected.",
      "You were satisfied with 4 of 5 harder-than-expected hard workouts.",
    ],
  })!;
  expect(joint.facts.has("overlap")).toBe(true);
  expect(joint.facts.has("satisfaction")).toBe(false);
  expect(joint.items.every((item) => numericCheck(item, joint.facts))).toBe(
    true,
  );
});

test("one recovery observation cannot borrow a count from another metric", () => {
  const selected = draftEvidence(
    JSON.stringify({
      context: draft.context,
      focus: "rise",
      observation: [draft.recovery[0]],
      familiar: [],
    }),
    e,
  )!;
  expect(selected.items[1].section).toBe("recovery");
  expect(selected.facts.has("fall")).toBe(false);
  expect(numericCheck(selected.items[1], selected.facts)).toBe(true);
  expect(
    numericCheck(
      { ...selected.items[1], text: draft.recovery[1] },
      selected.facts,
    ),
  ).toBe(false);
});

test("only a capable phone can request an explicit abstention, with no history or source", () => {
  const limited = {
    context: ["You mentioned a planned swim."],
    focus: "limited",
    observation: [],
    familiar: [],
  };
  const parse = (patch: object) =>
    draftEvidence(JSON.stringify({ ...limited, ...patch }), e, true);
  expect(draftEvidence(JSON.stringify(limited), e)).toBeNull();
  const result = parse({})!;
  expect(result.limited).toBe(true);
  expect(result.items).toEqual([
    { id: "s1", section: "context", text: limited.context[0] },
  ]);
  expect([...result.facts.values()].every((f) => f.section === "context")).toBe(
    true,
  );
  for (const patch of [
    { context: [] },
    { context: ["Today.\nHistory."] },
    { observation: ["You trained."] },
    { familiar: ["A past swim."] },
    { focus: "rise" },
    { focus: "inferred" },
  ])
    expect(parse(patch)).toBeNull();
  const multiple = new Map(e);
  multiple.set("local.m1", {
    section: "familiar",
    candidate: "m1",
    fact: "An earlier morning",
  });
  const withSource = (familiarSource: string) =>
    draftEvidence(
      JSON.stringify({ ...limited, familiarSource }),
      multiple,
      true,
    );
  expect(withSource("m1")).toBeNull();
  expect(withSource("none")?.source).toBeUndefined();
});

test("distinct rated dates cannot become a recent training window", () => {
  const valid =
    "On 7 distinct matched dates, 5 of 8 rated hard workouts felt harder than expected.";
  const training = (text: string) =>
    numericCheck({ id: "s1", section: "training", text }, e);
  expect(training(valid)).toBe(true);
  for (const window of ["past 7 days", "last 7 days", "previous 7 days"])
    expect(
      training(
        valid.replace("On 7 distinct matched dates", "Over the " + window),
      ),
    ).toBe(false);
});

test("search is negotiated, constrained to today's words and isolated from verification", () => {
  const sample = new Map(e);
  sample.set("currentNote", {
    section: "context",
    fact: "morning note",
    note: "Fictional swim after kayaking.",
  });
  const search = {
    sport: "Swimming",
    previous: "none",
    metric: "energy",
    question: "experience",
    terms: ["kayaking", "Injected", "KAYAKING"],
  };
  const body = {
    context: ["You mentioned a swim."],
    focus: "limited",
    familiar: [],
    observation: [],
    search,
  };
  const parse = (s: unknown) =>
    draftEvidence(JSON.stringify({ ...body, search: s }), sample, true, true);
  expect(parse(search)?.search?.terms).toEqual(["kayaking"]);
  expect(draftEvidence(JSON.stringify(body), sample, true)).toBeNull();
  for (const question of ["loadHrv3", "loadHrv7"] as const) {
    expect(parse({ ...search, question })?.search?.question).toBe(question);
  }
  expect(parse({ ...search, question: "loadHrv4" })).toBeNull();
  sample.delete("currentNote");
  expect(parse({ ...search, question: "loadHrv7" })?.search?.question).toBe(
    "none",
  );
  expect(parse({ ...search, sport: "custom" })).toBeNull();
  expect(parse({ ...search, extra: 1 })).toBeNull();
  expect(parse(undefined)).toBeNull();
  expect(writePrompt(sample, true, true).format.schema).toMatchObject({
    required: expect.arrayContaining(["search"]),
  });
  const result = parse(search)!;
  expect(verifyPrompt(result.facts, result.items).input).not.toContain(
    "Injected",
  );
});

test("independent sections keep one verified fact per group and a separate memory", () => {
  const sample = new Map(e);
  sample.set("local.m1", {
    section: "familiar",
    candidate: "m1",
    fact: "You went swimming.",
  });
  const body = {
    context: ["You reported low energy."],
    training: [
      {
        id: "difficulty",
      },
    ],
    recovery: [{ id: "rise", text: "Your HRV rose." }],
    familiarSource: "m1",
    familiar: ["You went swimming."],
  };
  const read = (patch = {}) =>
    draftEvidence(
      JSON.stringify({ ...body, ...patch }),
      sample,
      true,
      false,
      true,
    );
  const result = read()!;
  expect(result?.items.map((i) => i.section)).toEqual([
    "context",
    "training",
    "recovery",
    "familiar",
  ]);
  expect(result.facts.has("fall")).toBe(false);
  expect(result.facts.has("satisfaction")).toBe(false);
  const kept = selectSentences(
    result.items,
    { s1: ok, s2: bad, s3: ok, s4: ok },
    result.facts,
  )!.kept;
  expect(kept.training).toEqual([]);
  expect(kept.recovery).toHaveLength(1);
  expect(kept.familiar).toHaveLength(1);
  expect(read({ training: body.recovery })).toBeNull();
  expect(read({ training: [...body.training, ...body.training] })).toBeNull();
  expect(read({ familiarSource: "none" })).toBeNull();
  expect(
    read({ training: [], recovery: [], familiar: [], familiarSource: "none" })
      ?.limited,
  ).toBe(true);
  expect(read({ training: [], recovery: [] })?.limited).toBe(false);
  expect(read({ recovery: [] })?.items.map((i) => i.section)).toEqual([
    "context",
    "training",
    "familiar",
  ]);
});

test("decisions distinguish unselected facts, missing evidence and rejected claims", () => {
  const kept = { context: ["Today"], training: [], recovery: [], familiar: [] };
  const result = sectionDecisions(
    e,
    [{ id: "s2", section: "recovery", text: "never store this" }],
    kept,
  );
  expect(result).toEqual({
    training: "omitted",
    recovery: "rejected",
    familiar: "unavailable",
  });
  expect(
    sectionDecisions(e, [{ id: "s2", section: "day3", text: "Later" }], {
      ...kept,
      day3: ["Later"],
    }).recovery,
  ).toBe("verified");
});

test("familiar rejections distinguish relevance from unsupported facts without returning the rejected sentence", () => {
  const items = [
    { id: "s1", section: "context" as const, text: "Today." },
    { id: "s2", section: "training" as const, text: "Training." },
    {
      id: "s3",
      section: "familiar" as const,
      text: "Private discarded sentence.",
    },
  ];
  for (const [reason, issue] of [
    ["unrelated_memory", "connection"],
    ["unsupported_claim", "evidence"],
    ["incorrect_time", "timing"],
  ]) {
    const verdicts = decisions(
      JSON.stringify({
        sentences: {
          s1: ok,
          s2: ok,
          s3: { verdict: "insufficient_evidence", reason },
        },
      }),
      items,
    );
    expect(verdicts).not.toBeNull();
    const result = selectSentences(items, verdicts!, e)!;
    expect(result.kept.familiar).toEqual([]);
    const trace = sectionDecisions(e, items, result.kept, result.removed);
    expect(trace).toMatchObject({ familiar: "rejected", familiarIssue: issue });
    expect(JSON.stringify(trace)).not.toContain("Private");
  }
});

test("an unrelated day cannot leave an orphan workout behind", () => {
  const sample = new Map(e);
  sample.set("memory", { section: "familiar", fact: "A ride." });
  const result = selectSentences(
    [
      { id: "s1", section: "context", text: "Today." },
      { id: "s2", section: "familiar", text: "An unrelated earlier morning." },
      { id: "s3", section: "familiar", text: "You logged a ride." },
    ],
    {
      s1: ok,
      s2: { verdict: "insufficient_evidence", reason: "unrelated_memory" },
      s3: ok,
    },
    sample,
  )!;
  expect(result.kept.familiar).toEqual([]);
  expect(result.usable).toBe(false);
});

test("the verifier sees only the chosen day across local and recalled candidates", () => {
  const sample = new Map([...e].filter(([, f]) => f.section !== "familiar"));
  const ids = ["m1", "m2", "memory"];
  for (const candidate of ids) {
    sample.set(candidate, {
      section: "familiar",
      candidate,
      fact: "Earlier morning",
      note: "note-" + candidate,
    });
    sample.set(candidate + ".workout", {
      section: "familiar",
      candidate,
      fact: "session-" + candidate,
    });
  }
  for (const source of ids) {
    const draft = draftEvidence(
      JSON.stringify({
        context: ["Today."],
        training: [],
        recovery: [],
        familiarSource: source,
        familiar: ["A previous ride."],
      }),
      sample,
      true,
      false,
      true,
    );
    expect(draft).not.toBeNull();
    const input = verifyPrompt(draft!.facts, draft!.items, true).input;
    for (const id of ids) {
      expect(input.includes("note-" + id)).toBe(id === source);
      expect(input.includes("session-" + id)).toBe(id === source);
    }
  }
});
