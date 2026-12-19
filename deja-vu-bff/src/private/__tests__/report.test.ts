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
import { evidence } from "../writer";
import { writePrompt, verifyPrompt } from "../structured";
import { verifier } from "../generate";
import { localDay, reportLimits } from "../limits";
import { openStore } from "../store";
import { report } from "../report";

function fixture(name: NoteScenario = "twoSessions", notes = true) {
  return {
    id: crypto.randomUUID(),
    day: localDay(new Date()),
    mode: "automatic",
    consent: { reports: true, notes, verification: true },
    context: noteTrialContext(name, notes),
  };
}
test("all six V2 inputs pass, without relaying instructions, private lookup maps or unapproved notes", () => {
  for (const scenario of noteScenarios)
    for (const enabled of [true, false]) {
      const f = fixture(scenario, enabled);
      f.context.limits.push("LEAK");
      const parsed = requestSchema.parse(f);
      for (const request of [
        writePrompt(evidence(parsed.context)),
        verifyPrompt(evidence(parsed.context), [
          { id: "s1", section: "today", text: "Fictional." },
        ]),
      ]) {
        expect(request.input).not.toContain("LEAK");
        expect(request.input.includes('"note":')).toBe(enabled);
        expect(request.input).not.toContain(f.id);
        expect(request.input).not.toContain(f.day);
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
    { reports: true, notes: true },
    { reports: false, notes: true },
    { reports: true, notes: false, verification: true },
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
              {
                type: "output_text",
                text: calls === 1 ? "secret" : JSON.stringify(prose),
              },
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

const prose = {
  today: ["You logged 6 h 5 min of sleep."],
  history: ["You had 8 similar mornings.", "You logged 800 sessions."],
};
const supported = { verdict: "supported", reason: "none" };
const valid = { sentences: { s1: supported, s2: supported, s3: supported } };
function output(model: string, result: unknown, input = 100) {
  return Response.json({
    status: "completed",
    model,
    usage: { input_tokens: input, output_tokens: 50 },
    output: [
      {
        type: "message",
        content: [{ type: "output_text", text: JSON.stringify(result) }],
      },
    ],
  });
}
function request(payload: unknown) {
  return new Request("https://example.test/v1/reports", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}
test("a single attempt pays for both stages and retains no draft, note or credential", async () => {
  const dir = mkdtempSync(join(tmpdir(), "verified-"));
  const file = join(dir, "test.sqlite");
  const store = openStore(file);
  const token = store.pair(store.issueCode())!;
  const f = fixture();
  const payloads: string[] = [];
  try {
    const provider = {
      limits: reportLimits({}),
      key: "fake-secret",
      send: async (_: string, init: RequestInit) => {
        const raw = String(init.body);
        payloads.push(raw);
        const { model } = JSON.parse(raw);
        return output(model, model === verifier ? valid : prose);
      },
    };
    const response = await report(request(f), store, provider, token);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      id: f.id,
      writer: { model: "gpt-6.2-sol", promptVersion: "C-prose-3" },
      similarMornings: 8,
      today: prose.today,
      history: [prose.history[0]],
    });
    expect(payloads.length).toBe(2);
    for (const raw of payloads) {
      expect(raw).not.toContain(token);
      expect(raw).not.toContain(f.id);
      expect(raw).not.toContain(f.day);
    }
    expect(store.stats(0)).toMatchObject({
      usage: { calls: 2, costNanoUsd: 1000000 },
      open: { attempts: 0 },
      warnings: 1,
      rejected: 0,
    });
    expect((await report(request(f), store, provider, token)).status).toBe(409);
    expect(
      (await report(request(fixture()), store, provider, token)).status,
    ).toBe(429);
    expect(payloads.length).toBe(2);
    const bytes = readFileSync(file);
    for (const value of [
      token,
      f.id,
      provider.key,
      ...prose.today,
      ...prose.history,
      f.context.reference.note!,
    ])
      expect(bytes.includes(value)).toBe(false);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
test("no partial verdict maps, verifier outages, extra spending or revoked reports escape", async () => {
  for (const mode of [
    "missing",
    "refusal",
    "budget",
    "revoked",
    "offline",
    "empty",
    "cancel",
  ]) {
    const store = openStore(":memory:");
    const token = store.pair(store.issueCode())!;
    const controller = new AbortController();
    const req = new Request(request(fixture()), { signal: controller.signal });
    let calls = 0;
    try {
      const res = await report(
        req,
        store,
        {
          key: "fictional",
          limits: reportLimits(
            mode === "budget" ? { REPORT_MONTHLY_USD: "0.03" } : {},
          ),
          send: async () => {
            calls++;
            if (calls === 1) {
              if (mode === "cancel") controller.abort();
              return output(
                "gpt-6.2-sol",
                prose,
                mode === "budget" ? 14000 : 100,
              );
            }
            if (mode === "offline") throw Error("transport");
            if (mode === "revoked") store.revokeAll();
            if (mode === "refusal")
              return Response.json({
                model: verifier,
                status: "completed",
                usage: { input_tokens: 3, output_tokens: 5 },
                output: [{ type: "message", content: [{ type: "refusal" }] }],
              });
            if (mode === "empty")
              return output(verifier, {
                sentences: {
                  ...valid.sentences,
                  s1: {
                    verdict: "insufficient_evidence",
                    reason: "unsupported_claim",
                  },
                },
              });
            return output(
              verifier,
              mode === "missing" ? { sentences: { s1: supported } } : valid,
            );
          },
        },
        token,
      );
      expect(await res.json()).toEqual({ fallback: true });
      expect(res.status).toBe(
        mode === "budget"
          ? 429
          : mode === "revoked" || mode === "cancel"
            ? 401
            : mode === "offline"
              ? 503
              : 502,
      );
      expect(calls).toBe(mode === "budget" || mode === "cancel" ? 1 : 2);
      expect(store.stats(0).open.attempts).toBe(mode === "offline" ? 1 : 0);
    } finally {
      store.close();
    }
  }
});

test("recalled facts require a current morning note and cannot alter match counts or leak IDs", async () => {
  const { pair } = await import("../../trial/embeddings/pairedReports");
  const base = fixture();
  const parse = (context: unknown) =>
    requestSchema.safeParse({ ...base, context });
  const validated = requestSchema.parse({ ...base, context: pair(0, true) });
  const facts = evidence(validated.context);
  const ordinary = evidence(
    requestSchema.parse({ ...base, context: pair(0, false) }).context,
  );
  expect([...facts].filter(([key]) => !key.startsWith("memory"))).toEqual([
    ...ordinary,
  ]);
  expect(facts.get("memory.next")?.fact).toContain("energy 4/5");
  expect(facts.get("memory.workout0")?.fact).toContain("Walking");
  const c = pair(1, true);
  expect(
    parse({ ...c, reference: { ...c.reference, note: undefined } }).success,
  ).toBe(false);
  expect(
    parse({ ...c, recalled: { ...c.recalled, date: "2026-01-02" } }).success,
  ).toBe(false);
  expect(
    requestSchema.safeParse({
      ...base,
      context: c,
      consent: { ...base.consent, notes: false },
    }).success,
  ).toBe(false);
});
