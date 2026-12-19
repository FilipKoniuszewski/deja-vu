import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { adapter } from "../../__tests__/sqliteAdapter";
import { openHistory } from "../../history/store";
import { morningSync } from "../store";

const day = "2026-03-29"; // Warsaw spring transition
function saved(time = "08:00:00", note = "Fikcyjna notatka") {
  const recordedAt = new Date(day + "T08:00:00").toISOString();
  const updatedAt = new Date(day + "T" + time).toISOString();
  return { status: "saved", recordedAt, updatedAt, note };
}

async function setup(read, db = new Database(":memory:")) {
  const sql = adapter(db);
  const history = await openHistory(sql);
  const sync = morningSync(sql, () => crypto.randomUUID(), read);
  return { db, history, sync };
}

test("upgrade v1, reopen a pending edit and keep history deletion independent", async () => {
  const dir = mkdtempSync(join(tmpdir(), "morning-sync-"));
  const file = join(dir, "fictional.db");
  let db = new Database(file);
  let entry = saved();
  try {
    db.exec(`CREATE TABLE reports(id TEXT PRIMARY KEY,day TEXT,savedAt INTEGER,
      text TEXT,model TEXT,promptVersion TEXT,evidence TEXT,vote TEXT);
      INSERT INTO reports VALUES('r','2026-03-29',1,'Example','test','v1','{}','Useful');
      PRAGMA user_version=1;`);
    const { sync, history } = await setup(async () => entry, db);
    expect(db.query("PRAGMA user_version").get().user_version).toBe(3);
    expect(await history.choice("r")).toBe("Useful");
    expect(await sync.pending()).toEqual([]);
    await sync.reconcile(day);
    const [first] = await sync.pending();
    expect(first).toEqual({
      operation: "upsert",
      id: expect.any(String),
      revision: 1,
    });
    expect(await sync.dayFor(first.id, 1)).toBeUndefined();
    expect(await sync.dayFor(first.id, 1, "upload")).toBe(day);
    await sync.reconcile(day);
    expect(await sync.pending()).toEqual([first]);
    entry = saved("12:00:00", "Zmiana");
    await sync.reconcile(day);
    expect(await sync.acknowledge(first)).toBe(true);
    db.close();
    db = new Database(file);
    const reopened = await setup(async () => entry, db);
    const second = { ...first, revision: 2 };
    expect(await reopened.sync.pending()).toEqual([second]);
    expect(await reopened.sync.dayFor(first.id, 1)).toBeUndefined();
    expect(
      db.query("SELECT indexedRevision FROM morning_sync").get()
        .indexedRevision,
    ).toBe(1);
    expect(await reopened.history.choice("r")).toBe("Useful");
    await reopened.history.clear();
    expect(await reopened.sync.pending()).toEqual([second]);
    expect(await reopened.sync.acknowledge({ ...second, revision: 3 })).toBe(
      false,
    );
    expect(await reopened.sync.acknowledge(second)).toBe(true);
    expect(await reopened.sync.acknowledge(first)).toBe(false);
    expect(await reopened.sync.acknowledge(second)).toBe(false);
    expect(await reopened.sync.pending()).toEqual([]);
    expect(await reopened.sync.dayFor(first.id, 2)).toBe(day);
    expect(await reopened.sync.dayFor(first.id, 2, "upload")).toBeUndefined();
    expect(
      JSON.stringify(db.query("SELECT * FROM morning_sync").all()),
    ).not.toMatch(/Zmiana|Fikcyjna/);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("ineligible or deleted originals erase the mapping until exact deletion acknowledgement", async () => {
  for (const removed of [
    null,
    { status: "skipped" },
    saved("08:01:00", "  "),
    saved("12:00:00.001"),
  ]) {
    let entry = removed;
    const { db, sync } = await setup(async () => entry);
    await sync.reconcile(day);
    expect(await sync.pending()).toEqual([]);
    entry = saved();
    await sync.reconcile(day);
    const [first] = await sync.pending();
    entry = removed;
    await sync.reconcile(day);
    await sync.reconcile(day);
    const deletion = { id: first.id, revision: 2, operation: "delete" };
    expect(await sync.pending()).toEqual([deletion]);
    expect(db.query("SELECT * FROM morning_sync").get()).toEqual({
      id: first.id,
      revision: 2,
      day: null,
      recordedAt: null,
      updatedAt: null,
      indexedRevision: null,
    });
    expect(await sync.acknowledge(first)).toBe(false);
    expect(await sync.dayFor(first.id, 2, "upload")).toBeUndefined();
    entry = saved();
    await sync.reconcile(day);
    const [, replacement] = await sync.pending();
    expect(replacement.id).not.toBe(first.id);
    expect(await sync.acknowledge({ ...deletion, revision: 1 })).toBe(false);
    expect(await sync.acknowledge(deletion)).toBe(true);
    expect(await sync.pending()).toEqual([replacement]);
    db.close();
  }
});

test("recover a missed replacement and withdraw without reviving pending deletions", async () => {
  let entry = saved();
  const { db, sync } = await setup(async () => entry);
  await sync.reconcile(day);
  const [first] = await sync.pending();
  await sync.acknowledge(first);
  const next = saved("09:00:00");
  entry = { ...next, recordedAt: next.updatedAt };
  await sync.reconcile(day);
  const [old, current] = await sync.pending();
  expect(await sync.pending(1)).toEqual([old]);
  expect(old).toEqual({ id: first.id, operation: "delete", revision: 2 });
  expect(current.id).not.toBe(first.id);
  expect(current.revision).toBe(1);
  await sync.withdraw();
  await sync.withdraw();
  expect(await sync.pending()).toEqual([
    old,
    { ...current, operation: "delete", revision: 2 },
  ]);
  db.close();
});

test("serialize original reads and preserve work on Keychain errors", async () => {
  let calls = 0;
  let finish;
  const slow = new Promise((resolve) => {
    finish = resolve;
  });
  const { db, sync } = await setup(async () => {
    calls++;
    if (calls === 1) return slow;
    if (calls === 3) throw Error("Locked");
    return saved("09:00:00");
  });
  const first = sync.reconcile(day);
  const second = sync.reconcile(day);
  await Promise.resolve();
  expect(calls).toBe(1);
  finish(saved());
  await Promise.all([first, second]);
  const pending = await sync.pending();
  expect(pending[0].revision).toBe(2);
  await expect(sync.reconcile(day)).rejects.toThrow("Locked");
  await expect(sync.reconcile("2026-02-30")).rejects.toThrow();
  await sync.reconcile(day);
  expect(await sync.pending()).toEqual(pending);
  db.close();
});

test("pending reads wait for withdrawal and deletion survives a restart", async () => {
  const dir = mkdtempSync(join(tmpdir(), "withdraw-"));
  const file = join(dir, "test.db");
  let db = new Database(file);
  try {
    const { sync } = await setup(async () => saved(), db);
    await sync.reconcile(day);
    const [first] = await sync.pending();
    await sync.acknowledge(first);
    const withdrawal = sync.withdraw();
    const [pending] = await sync.pending();
    await withdrawal;
    expect(pending).toEqual({ operation: "delete", revision: 2, id: first.id });
    db.close();
    db = new Database(file);
    const reopened = await setup(async () => saved(), db);
    expect(await reopened.sync.pending()).toEqual([pending]);
    expect(await reopened.sync.acknowledge(pending)).toBe(true);
    expect(await reopened.sync.pending()).toEqual([]);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
