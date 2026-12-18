import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openStore } from "../store";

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
