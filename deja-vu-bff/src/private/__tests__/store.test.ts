import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openStore } from "../store";
import { formatStats } from "../stats";

test("codes expire, rotate and are consumed once, revocation cancels pending pairing", () => {
  let now = 0;
  const store = openStore(":memory:", () => now);
  try {
    const expired = store.issueCode();
    now += 300000;
    expect(store.pair(expired)).toBeNull();
    const old = store.issueCode();
    const code = store.issueCode();
    expect(store.pair(old)).toBeNull();
    const token = store.pair(code)!;
    expect(store.pair(code)).toBeNull();
    expect(store.accepts(token)).toBe(true);
    const pending = store.issueCode();
    store.revokeAll();
    expect(store.accepts(token)).toBe(false);
    expect(store.pair(pending)).toBeNull();
  } finally {
    store.close();
  }
});

test("expiry survives restart and leaves pairing intact without logging report data", () => {
  const dir = mkdtempSync(join(tmpdir(), "dejavu-db-"));
  const file = join(dir, "test.sqlite");
  let now = 0;
  const usage = {
    model: "fixture",
    promptVersion: "C",
    inputTokens: 10,
    cachedTokens: 2,
    outputTokens: 4,
    latencyMs: 200,
    costNanoUsd: 3000,
    note: "PRIVATE-NOTE",
  };
  let store = openStore(file, () => now);
  const admin = openStore(file, () => now);
  try {
    const code = admin.issueCode();
    const token = store.pair(code)!;
    expect(admin.pair(code)).toBeNull();
    store.recordUsage(usage);
    now++;
    store.recordUsage(usage);
    expect(() => store.recordUsage({ ...usage, cachedTokens: 11 })).toThrow();
    store.close();
    now = 90 * 86400000;
    store = openStore(file, () => now);
    const db = new Database(file, { readonly: true });
    try {
      const query = db.query("SELECT recorded_at FROM usage");
      expect(query.all()).toEqual([{ recorded_at: 1 }]);
      now++;
      store.sweep();
      expect(query.all()).toEqual([]);
      expect(store.accepts(token)).toBe(true);
      admin.revokeAll();
      expect(store.accepts(token)).toBe(false);
      for (const value of [code, token, usage.note])
        expect(readFileSync(file).includes(value)).toBe(false);
    } finally {
      db.close();
    }
  } finally {
    admin.close();
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("rejection codes migrate from version 2, keep only fixed terms and expire with usage", () => {
  const dir = mkdtempSync(join(tmpdir(), "dejavu-db-"));
  const file = join(dir, "test.sqlite");
  let now = Date.UTC(2026, 11, 18, 17, 55);
  let store = openStore(file, () => now);
  try {
    const token = store.pair(store.issueCode())!;
    store.close();
    const legacy = new Database(file);
    legacy.exec("DROP TABLE rejections; PRAGMA user_version=2");
    legacy.close();
    store = openStore(file, () => now);
    expect(store.accepts(token)).toBe(true);
    store.recordUsage({
      model: "gpt-6.2-sol",
      promptVersion: "C-sources-1",
      inputTokens: 1200,
      cachedTokens: 0,
      outputTokens: 180,
      costNanoUsd: 2634000,
      latencyMs: 3070,
    });
    store.recordRejection({
      promptVersion: "C-sources-1",
      reason: "outcome-sample",
      section: "history",
      sentence: 2,
      source: "rise",
    });
    now++;
    store.recordRejection({
      promptVersion: "C-sources-1",
      reason: "forbidden-word",
      section: "today",
      sentence: 0,
      source: "PRIVATE NOTE TEXT",
      term: "felt heavy; legs were sore",
    });
    expect(() =>
      store.recordRejection({ promptVersion: "C", reason: "Free text" }),
    ).toThrow();
    const stats = store.stats(now - 86400000);
    expect(stats.usage).toMatchObject({ calls: 1, costNanoUsd: 2634000 });
    expect(stats.rejected).toBe(2);
    expect(stats.rejections[0]).toMatchObject({
      reason: "forbidden-word",
      source: null,
      term: null,
    });
    const printed = formatStats(stats, 30);
    expect(printed).toContain("Estimated cost     $0.0026");
    expect(printed).toContain("outcome-sample history #3  source rise");
    expect(readFileSync(file).includes("PRIVATE NOTE")).toBe(false);
    now += 90 * 86400000;
    store.sweep();
    expect(store.stats(0).rejected).toBe(0);
    expect(store.accepts(token)).toBe(true);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
