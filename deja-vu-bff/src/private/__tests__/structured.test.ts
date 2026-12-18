import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { cases, facts } from "./fixtures/verification";
import {
  writePrompt,
  verifyPrompt,
  decisions,
  numberSentences,
  selectSentences,
  numericCheck,
} from "../structured";
import { metrics, requestReport } from "../../openai";

const e = facts("twoSessions", true, true);
const draft = {
  today: ["You noted that recovery felt slow."],
  history: [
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
    { ...draft, today: [] },
    { ...draft, extra: [] },
    { ...draft, history: Array(8).fill("a") },
    { ...draft, today: ["a\nb"] },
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
    today: draft.today,
    history: draft.history.slice(1),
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
    const selected = selectSentences(row.result, results, evidence);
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
