import { expect, test } from "bun:test";
import { generate } from "../generate";
import { localDay, reportLimits } from "../limits";
import { openStore } from "../store";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const draft = new Map([
  [
    "rise",
    {
      section: "recovery" as const,
      fact: "HRV rose on 2 of 3 paired mornings",
    },
  ],
  [
    "currentNote",
    { section: "context" as const, fact: "your note", note: "fictional note" },
  ],
]);
const attempt = {
  id: crypto.randomUUID(),
  day: localDay(new Date()),
  mode: "manual" as const,
};
const limits = reportLimits({});
test("a concurrent retry cannot spend twice, refused output is billed without retaining content", async () => {
  const dir = mkdtempSync(join(tmpdir(), "usage-"));
  const file = join(dir, "test.sqlite");
  const store = openStore(file);
  const token = store.pair(store.issueCode())!;
  const signal = new AbortController().signal;
  let calls = 0;
  const provider = {
    limits,
    key: "fixture-key",
    send: async () => {
      calls++;
      return Response.json({
        status: "incomplete",
        model: "gpt-6.2-sol",
        output: [],
        usage: {
          input_tokens: 80,
          input_tokens_details: { cached_tokens: 10 },
          output_tokens: 5,
        },
      });
    },
  };
  try {
    const run = () => generate(store, provider, attempt, draft, token, signal);
    expect(await Promise.all([run(), run()])).toEqual([
      { error: "rejected" },
      { error: "duplicate" },
    ]);
    expect(calls).toBe(1);
    const db = new Database(file, { readonly: true });
    try {
      expect(db.query("SELECT * FROM usage").get()).toMatchObject({
        model: "gpt-6.2-sol",
        prompt_version: "C-focus-1",
        input_tokens: 80,
        cached_tokens: 10,
        output_tokens: 5,
        cost_nano_usd: 191000,
        latency_ms: expect.any(Number),
      });
      expect(db.query("SELECT reserved FROM attempts").get()).toEqual({
        reserved: 0,
      });
    } finally {
      db.close();
    }
    for (const value of ["fictional note", attempt.id, provider.key])
      expect(readFileSync(file).includes(value)).toBe(false);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("transport failure hides provider details and holds budget without retry", async () => {
  const store = openStore(":memory:");
  const token = store.pair(store.issueCode())!;
  const signal = new AbortController().signal;
  let calls = 0;
  const provider = {
    limits: { ...limits, monthlyNanoUsd: 20000000 },
    key: "fixture",
    send: async () => {
      calls++;
      throw Error("sensitive content");
    },
  };
  try {
    expect(
      await generate(store, provider, attempt, draft, token, signal),
    ).toEqual({
      error: "unavailable",
    });
    expect(
      await generate(
        store,
        provider,
        { ...attempt, id: crypto.randomUUID() },
        draft,
        token,
        signal,
      ),
    ).toEqual({ error: "budget" });
    expect(calls).toBe(1);
  } finally {
    store.close();
  }
});
