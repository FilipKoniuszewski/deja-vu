import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  noteTrialContext,
  noteScenarios,
  type NoteScenario,
} from "../../../../deja-vu-app/scripts/reportNotes";
import { requestSchema } from "../context";
import { draft, evidence, review, validate } from "../writer";
import { localDay, reportLimits } from "../limits";
import { openStore } from "../store";
import { report } from "../report";

function fixture(name: NoteScenario = "twoSessions", notes = true) {
  return {
    id: crypto.randomUUID(),
    day: localDay(new Date()),
    mode: "automatic",
    consent: { reports: true, notes },
    context: noteTrialContext(name, notes),
  };
}
const sources = (name: NoteScenario = "twoSessions", notes = true) =>
  evidence(requestSchema.parse(fixture(name, notes)).context);
const sleep = { source: "sleep", text: "You logged 6 h 5 min of sleep." };
const matches = { source: "matches", text: "You had 8 similar mornings." };
const difficulty = {
  source: "difficulty",
  text: "You found 5 of 8 rated hard workouts across 7 days harder than expected.",
};
const joint = {
  source: "riseLessRested",
  text: "HRV rose while you felt less rested on 2 of 5 paired mornings after single-workout days.",
};
const memory = { source: "matches", text: "You had 1 similar morning." };
const note = {
  source: "m1.c1",
  text: "In your note from that morning, you described fresh legs but low motivation.",
};
const body = (today = [sleep], history = [matches, difficulty, joint]) =>
  JSON.stringify({ today, history });

test("all six V2 inputs pass, without relaying instructions, private lookup maps or unapproved notes", () => {
  for (const scenario of noteScenarios)
    for (const enabled of [true, false]) {
      const f = fixture(scenario, enabled);
      f.context.limits.push("LEAK");
      const parsed = requestSchema.parse(f);
      const request = draft(evidence(parsed.context));
      expect(request.input).not.toContain("LEAK");
      expect(request.input.includes('"note":')).toBe(enabled);
      expect(request.input).not.toContain(f.id);
      expect(request.input).not.toContain(f.day);
    }
});
test("accepted and rejected reports leave no plaintext notes, drafts or credentials in SQLite", async () => {
  for (const scenario of noteScenarios)
    for (const notes of [false, true]) {
      const dir = mkdtempSync(join(tmpdir(), "dejavu-report-"));
      const file = join(dir, "test.sqlite");
      const store = openStore(file);
      try {
        const token = store.pair(store.issueCode())!;
        const key = crypto.randomUUID();
        const payload = fixture(scenario, notes);
        const sparse = scenario === "oneMemory";
        const unsupported = "You had no next-morning HRV available.";
        const dash = {
          source: "sleep",
          text: "You logged 6 h 5 min of sleep — a short night.",
        };
        const text = sparse
          ? body([sleep], [memory, { source: "m1.c1", text: unsupported }])
          : body([dash]);
        let input = "";
        const response = await report(
          new Request("https://example.test/v1/reports", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }),
          store,
          {
            key,
            limits: reportLimits({}),
            send: async (_, options) => {
              input = JSON.parse(String(options.body)).input;
              return Response.json({
                status: "completed",
                model: "gpt-6.2-sol",
                usage: { input_tokens: 100, output_tokens: 50 },
                output: [
                  { type: "message", content: [{ type: "output_text", text }] },
                ],
              });
            },
          },
          token,
        );
        expect(response.status).toBe(sparse ? 502 : 200);
        const expected = review(text, sources(scenario, notes));
        const rows = (
          "rejected" in expected
            ? [{ ...expected.rejected, severity: "rejected" }]
            : expected.warnings.map((w) => ({ ...w, severity: "warning" }))
        ).map((row) =>
          expect.objectContaining({ ...row, term: row.term ?? null }),
        );
        expect(store.stats(0).findings).toEqual(rows);
        if (sparse)
          expect(store.stats(0).findings[0]).toMatchObject({
            severity: "rejected",
            section: "history",
            sentence: 1,
            source: "m1.c1",
          });
        if (!sparse)
          expect(store.stats(0)).toMatchObject({ rejected: 0, warnings: 1 });
        if (!sparse)
          expect(Object.keys(await response.clone().json()).sort()).toEqual([
            "id",
            "report",
            "sources",
          ]);
        expect(response.headers.get("cache-control")).toBe("no-store");
        if (sparse) expect(await response.json()).toEqual({ fallback: true });
        const bytes = readFileSync(file);
        expect(bytes.includes("gpt-6.2-sol")).toBe(true);
        for (const source of sources(scenario, true).values()) {
          if (!source.note) continue;
          expect(input.includes(source.note)).toBe(notes);
          expect(bytes.includes(source.note)).toBe(false);
        }
        for (const value of [token, key, payload.id, dash.text, unsupported])
          expect(bytes.includes(value)).toBe(false);
      } finally {
        store.close();
        rmSync(dir, { recursive: true, force: true });
      }
    }
});

test("reject permission, provenance, sample and timing violations before spending", () => {
  const f = fixture();
  const c = f.context;
  const invalid = (patch: object) =>
    expect(
      requestSchema.safeParse({ ...f, context: { ...c, ...patch } }).success,
    ).toBe(false);
  for (const consent of [
    { reports: false, notes: true },
    { reports: true, notes: false },
    { reports: true },
  ])
    expect(requestSchema.safeParse({ ...f, consent }).success).toBe(false);
  invalid({ localDates: {} });
  invalid({ version: 1 });
  invalid({ similarMornings: 0 });
  invalid({ similarMornings: 1e15 });
  invalid({ recordedSessions: 1 });
  invalid({
    reference: {
      ...c.reference,
      previousSevenDays: { ...c.reference.previousSevenDays, complete: false },
    },
  });
  invalid({ training: { ...c.training, harderAndSatisfied: 6 } });
  invalid({
    laterCheckIn: {
      updatedLocalTime: "10:30",
      scoresOutOfFive: c.reference.scoresOutOfFive,
    },
  });
  invalid({ experiences: [{ ...c.experiences[0], source: "m99" }] });
  invalid({
    experiences: [
      {
        ...c.experiences[0],
        workouts: [{ ...c.experiences[0].workouts[0], uuid: "private" }],
      },
    ],
  });
  const n = structuredClone(c.nextMorning);
  n.ratings[0].withHrv!.sources[0] = "m1";
  invalid({ nextMorning: n });
  const sparse = fixture("oneMemory", false);
  sparse.context.experiences = [];
  expect(requestSchema.safeParse(sparse).success).toBe(false);
});
test("check the joint denominator, workload group, units, timing and source of every sentence", () => {
  const facts = sources();
  expect(validate(body(), facts)?.report).toBe(
    sleep.text +
      "\n\n" +
      [matches, difficulty, joint].map((x) => x.text).join(" "),
  );
  for (const [from, to] of [
    ["2 of 5", "2 of 6"],
    ["single-workout", "multiple-workout"],
    ["rose", "fell"],
    ["less", "more"],
    ["7 days", "7 sessions"],
    ["6 h", "6 ms"],
    ["5 of 8", "4 of 8"],
    ["riseLessRested", "rise"],
    ["You had", "Today you had"],
    ["You logged", "You should aim for"],
    ["You logged", "You logged " + "very ".repeat(85)],
  ])
    expect(validate(body().replace(from, to), facts)).toBeNull();
  expect(validate(body([sleep], [matches, joint, joint]), facts)).toBeNull();
  expect(validate(body([sleep], [matches]), facts)).toBeNull();
  expect(validate("bad json", facts)).toBeNull();
});
test("multiple recorded workouts preserve the paired sample and HRV direction", () => {
  const context = requestSchema.parse(fixture()).context;
  context.nextMorning.group = "2+ workouts";
  const facts = evidence(context);
  const text =
    "Your HRV rose on 3 of 6 paired mornings after days with multiple recorded workouts.";
  const draft = body([sleep], [matches, { source: "rise", text }]);
  expect(validate(draft, facts)?.report).toContain(text);
  expect(validate(draft, sources())).toBeNull();
  for (const [from, to] of [
    ["multiple recorded workouts", "a single recorded workout"],
    ["multiple recorded workouts", "multiple recorded workouts per week"],
    ["3 of 6", "3 of 7"],
    ["rose", "fell"],
    ["paired mornings", "workouts"],
  ])
    expect(validate(draft.replace(from, to), facts)).toBeNull();
});

test("late edits cannot establish a skipped or absent morning entry", () => {
  const late = sources("lateEdit");
  const later = {
    source: "later",
    text: "In your later note at 16:20, you described fatigue after work.",
  };
  expect(validate(body([later]), late)).not.toBeNull();
  for (const text of [
    "You had no morning check-in.",
    "In your later note at 16:20, you woke tired.",
    "In your later note at 16:21, you felt tired.",
  ])
    expect(validate(body([{ source: "later", text }]), late)).toBeNull();
});
test("sparse notes require attribution, distinguish workouts and cannot establish missing HRV", () => {
  const sparse = sources("oneMemory");
  expect(validate(body([sleep], [memory, note]), sparse)).not.toBeNull();
  expect(
    validate(body([sleep], [memory, note]), sources("oneMemory", false)),
  ).toBeNull();
  for (const text of [
    "You had fresh legs but low motivation.",
    "In your note from that morning, you had no next-morning HRV available.",
    "In your note from that morning, no HRV comparison was available.",
    "In your note from that morning, every workout was easy.",
  ])
    expect(
      validate(body([sleep], [memory, { source: note.source, text }]), sparse),
    ).toBeNull();
  expect(
    validate(
      body(
        [sleep],
        [
          memory,
          {
            source: "m1.w2",
            text: "In your note about that running session, you felt satisfied.",
          },
        ],
      ),
      sparse,
    ),
  ).toBeNull();
  expect(
    validate(
      body(
        [sleep],
        [
          memory,
          {
            source: "m1.w1",
            text: "Your note about that cycling session recalled a demanding effort.",
          },
        ],
      ),
      sparse,
    ),
  ).not.toBeNull();
});
test("invalid inputs consume no quota, rejected drafts never escape and revocation suppresses in-flight results", async () => {
  const store = openStore(":memory:");
  const token = store.pair(store.issueCode())!;
  let calls = 0;
  const provider = {
    key: "fictional",
    limits: reportLimits({}),
    send: async () => {
      calls++;
      if (calls === 2) store.revokeAll();
      return Response.json({
        status: "completed",
        model: "gpt-6.2-sol",
        output: [
          {
            type: "message",
            content: [
              { type: "output_text", text: calls === 1 ? "secret" : body() },
            ],
          },
        ],
        usage: { input_tokens: 100, output_tokens: 50 },
      });
    },
  };
  const run = (data: unknown) =>
    report(
      new Request("https://example.test/v1/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }),
      store,
      provider,
      token,
    );
  try {
    const f = fixture();
    expect(
      (await run({ ...f, consent: { reports: false, notes: true } })).status,
    ).toBe(422);
    expect(calls).toBe(0);
    const failed = await run(f);
    expect(failed.status).toBe(502);
    expect(await failed.json()).toEqual({ fallback: true });
    expect((await run(f)).status).toBe(409);
    expect((await run(fixture())).status).toBe(429);
    expect((await run({ ...fixture(), mode: "manual" })).status).toBe(401);
    expect(calls).toBe(2);
  } finally {
    store.close();
  }
});

test("do not remove load estimates or change the eligible sample", () => {
  const f = fixture();
  f.context.nextMorning.group = "High load";
  const parsed = requestSchema.parse(f);
  parsed.context.nextMorning.hrv!.coverage.reasons.push("estimated");
  const facts = evidence(parsed.context);
  const rise = {
    source: "rise",
    text: "HRV rose on 3 of 6 paired mornings after high-load days (estimated load).",
  };
  expect(validate(body([sleep], [matches, rise]), facts)).not.toBeNull();
  expect(
    validate(
      body([sleep], [matches, rise]).replace(" (estimated load)", ""),
      facts,
    ),
  ).toBeNull();
});

test("equivalent English wording preserves the units and paired population", () => {
  const paraphrase = body()
    .replace("logged 6 h 5 min of sleep", "slept for 6 hours and 5 minutes")
    .replace("HRV rose", "HRV went up")
    .replace("2 of 5", "2 out of the 5");
  expect(validate(paraphrase, sources())?.report).toContain("HRV went up");
  expect(
    validate(paraphrase.replace("hours", "minutes"), sources()),
  ).toBeNull();
});

test("replay cited Sol trials without weakening timing, units or workout attribution", () => {
  const file = new URL(
    "../../../../doc/experiments/ai/cited-trial-2026-12-18.jsonl",
    import.meta.url,
  );
  const rows = readFileSync(file, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  expect(rows).toHaveLength(6);
  for (const { scenario, notes, text } of rows) {
    const facts = sources(scenario, notes);
    // Keep the conservative guard against assigning a late entry to the morning.
    if (scenario === "lateEdit" && notes) {
      expect(validate(text, facts)).toBeNull();
      continue;
    }
    expect(validate(text, facts)).not.toBeNull();
    for (const [from, to] of [
      ["energy was 2/5", "energy was 3/5"],
      ["motivation was at 4/5", "motivation was at 2/5"],
      ["even as you felt less", "even as you felt more"],
      ["16:20", "08:00"],
      ["64 ms", "64 bpm"],
      ["following morning", "previous morning"],
      ["cycling session", "running session"],
      ["satisfied", "disappointed"],
      ["harder than", "easier than"],
    ]) {
      if (text.includes(from))
        expect(validate(text.replace(from, to), facts)).toBeNull();
    }
  }
});

test("each rejected draft names the failed rule without echoing its text", () => {
  const facts = sources();
  const reason = (text: string) => {
    const result = review(text, facts);
    return "rejected" in result ? result.rejected : null;
  };
  expect(reason(body())).toBeNull();
  for (const [from, to, expected] of [
    [
      "2 of 5",
      "2 of 6",
      { reason: "numbers", sentence: 2, source: "riseLessRested" },
    ],
    ["rose", "fell", { reason: "outcome-change", sentence: 2 }],
    ["single-workout", "multiple-workout", { reason: "outcome-sample" }],
    [
      "You logged",
      "You should aim for",
      { reason: "forbidden-word", term: "should", section: "today" },
    ],
    [
      "You had",
      "Today you had",
      { reason: "time-reference", term: "today", sentence: 0 },
    ],
    ["6 h", "6 ms", { reason: "units", term: "h", section: "today" }],
    [
      "hard workouts",
      "hard running workouts",
      { reason: "sport", term: "running", source: "difficulty" },
    ],
    [
      "single-workout days.",
      "single-workout days you rated disappointing.",
      { reason: "rating", term: "disappoint", source: "riseLessRested" },
    ],
    [
      "similar mornings.",
      "similar mornings before.",
      { reason: "time-reference", term: "before", source: "matches" },
    ],
    [
      "8 similar mornings",
      "8 mornings like this one",
      { reason: "forbidden-word", term: "one" },
    ],
    [
      "riseLessRested",
      "private-key",
      { reason: "unknown-source", sentence: 2 },
    ],
    ['"sleep"', '"matches"', { reason: "wrong-section", source: "matches" }],
  ] as const)
    expect(reason(body().replace(from, to))).toMatchObject(expected);
  expect(reason(body().replace("private-key", "x"))).toBeNull();
  expect(
    reason(body().replace("riseLessRested", "private-key")),
  ).not.toHaveProperty("source");
  expect(reason(body([sleep], [matches, joint, joint]))).toMatchObject({
    reason: "repeated-source",
  });
  expect(reason(body([sleep], [matches]))).toMatchObject({
    reason: "shape",
    term: "history.too_small",
  });
  expect(reason(body([sleep], [difficulty, joint]))).toMatchObject({
    reason: "missing-matches",
  });
  expect(reason("bad json")).toEqual({ reason: "json" });
  expect(
    reason(body().replace("8 similar mornings", "8 similar past mornings")),
  ).toMatchObject({
    reason: "fact-wording",
    source: "matches",
  });
});

test("wording, punctuation and paraphrase only warn when the facts hold", () => {
  const facts = sources();
  const warnings = (text: string) => {
    const result = review(text, facts);
    if ("rejected" in result) throw Error(result.rejected.reason);
    return result.warnings;
  };
  expect(warnings(body())).toEqual([]);
  expect(
    warnings(
      body().replace(
        "6 h 5 min of sleep.",
        "6 h 5 min of sleep — a short night.",
      ),
    ),
  ).toEqual([
    expect.objectContaining({
      reason: "characters",
      term: "U+2014",
      source: "sleep",
    }),
  ]);
  expect(
    warnings(body().replace("harder than expected", "tougher than planned")),
  ).toEqual([
    expect.objectContaining({
      reason: "training-missing",
      term: "harder than expected",
      source: "difficulty",
    }),
  ]);
  expect(
    warnings(
      body().replace(
        "You logged 6 h 5 min of sleep",
        "Your sleep lasted 6 h 5 min",
      ),
    ),
  ).toEqual([
    expect.objectContaining({ reason: "fact-wording", source: "sleep" }),
  ]);
});

test("today's scores may be described as ratings without changing the value or source", () => {
  const facts = sources();
  const rested = facts.get("rested")!.fact.match(/\d\/5/)![0];
  const energy = facts.get("energy")!.fact.match(/\d\/5/)![0];
  const today = (text: string, source = "rested") =>
    validate(body([sleep, { source, text }]), facts);
  for (const text of [
    `You rated feeling rested at ${rested}.`,
    `You rated how rested you felt at ${rested}.`,
    `This morning you rated feeling rested ${rested}.`,
  ])
    expect(today(text)).not.toBeNull();
  for (const text of [
    `You rated your energy as ${energy}.`,
    `You rated energy at ${energy}.`,
  ])
    expect(today(text, "energy")).not.toBeNull();
  const other = rested === "5/5" ? "4/5" : "5/5";
  for (const text of [
    `You rated feeling rested at ${other}.`,
    `You rated your energy at ${rested === energy ? other : energy}.`,
    `You rated feeling rested at ${rested} after your workout.`,
    `You rated feeling rested higher at ${rested}.`,
  ])
    expect(today(text)).toBeNull();
  const late = sources("lateEdit", false);
  const later = {
    source: "later.energy",
    text: "At 16:20, you rated your energy 2/5.",
  };
  expect(validate(body([later]), late)).not.toBeNull();
  for (const text of [
    "At 16:20, you rated your energy at 2/5 this morning.",
    "You rated your energy 2/5.",
  ])
    expect(validate(body([{ source: "later.energy", text }]), late)).toBeNull();
});
