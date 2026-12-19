import { Database } from "bun:sqlite";
import { test, expect } from "bun:test";
import { adapter } from "../../__tests__/sqliteAdapter";
import { localDay, makeEntry } from "../../checkin/morning";
import { openHistory } from "../../history/store";
import { forget } from "../../pairing/client";
import { tokenKey } from "../../pairing/origin";
import { memoryChoice, revokeMemory } from "../permission";
import { countNotes, importNotes } from "../import";
import { morningSync } from "../store";

const address = "https://fictional.local:3443";
const owner = tokenKey(address);
const now = new Date(2026, 11, 30, 11);
function saved(day, time = "07:00:00") {
  return makeEntry(
    day,
    { energy: 1, rested: 2, motivation: 3, soreness: 4 },
    "Fikcyjny wpis",
    null,
    new Date(day + "T" + time),
  );
}
async function fixture() {
  const db = new Database(":memory:");
  const sql = adapter(db);
  await openHistory(sql);
  const values = new Map([[owner, "a".repeat(64)]]);
  const vault = {
    read: async (k) => values.get(k) ?? null,
    save: async (k, v) => {
      values.set(k, v);
    },
    remove: async (k) => {
      values.delete(k);
    },
  };
  const notes = new Map();
  for (let i = 13; i <= 30; i++) {
    const day = localDay(new Date(2026, 11, i));
    notes.set(day, saved(day));
  }
  const uuid = () => crypto.randomUUID();
  const read = async (day) => notes.get(day) ?? null;
  const sync = morningSync(sql, uuid, read);
  const calls = [];
  const controller = new AbortController();
  const options = {
    address,
    vault,
    uuid,
    live: true,
    signal: controller.signal,
    queue: async () => sync,
    send: async (url, init) => {
      calls.push({ url, init, body: JSON.parse(init.body) });
      return { status: 204 };
    },
  };
  const run = (action) => importNotes(options, action, now);
  return { options, db, notes, sync, run, vault, calls, read, controller };
}

test("scan every possible local day through both clock changes without an annual cutoff", async () => {
  const keys = [];
  const entries = new Map([
    ["2026-12-13", saved("2026-12-13")],
    ["2027-03-28", saved("2027-03-28", "12:00:00")],
    ["2027-10-31", saved("2027-10-31", "12:00:00.001")],
    ["2027-11-02", { status: "skipped" }],
    ["2027-12-15", { ...saved("2027-12-15"), note: "  " }],
  ]);
  const count = await countNotes(
    async (day) => {
      keys.push(day);
      return entries.get(day) ?? null;
    },
    new AbortController().signal,
    new Date(2028, 0, 1),
  );
  expect(count).toEqual({
    count: 2,
    late: 1,
    skipped: 1,
    empty: 1,
    invalid: 0,
    includedEdits: [],
    excludedLate: ["2027-10-31"],
  });
  expect(new Set(keys).size).toBe(keys.length);
  expect(keys).toContain("2027-10-31");
  expect(keys.at(-1)).toBe("2026-12-12");
});

test("preview and report consent never allow imports or create mappings", async () => {
  const { db, sync, options, run, read, calls } = await fixture();
  try {
    await options.vault.save("reportConsent.live.v2." + owner, "notes");
    expect((await countNotes(read, options.signal, now)).count).toBe(18);
    await expect(run("resume")).rejects.toThrow();
    options.live = false;
    await expect(run("approve")).rejects.toThrow();
    expect(await memoryChoice(options.vault)).toBeNull();
    expect(await sync.pending()).toEqual([]);
    expect(calls).toHaveLength(0);
  } finally {
    db.close();
  }
});

test("bounded batches resume with the same IDs and send no dates, scores or timestamps", async () => {
  const { db, sync, options, run, calls } = await fixture();
  try {
    const send = options.send;
    options.send = async (...args) => {
      await send(...args);
      return { status: calls.length === 1 ? 204 : 503 };
    };
    await expect(run("approve")).rejects.toThrow();
    expect((await sync.pending()).length).toBe(2);
    options.send = send;
    expect(await run("resume")).toBe(2);
    expect(await run("resume")).toBe(0);
    expect(calls.map((c) => c.body.items.length)).toEqual([16, 2, 2]);
    expect(calls[2].body).toEqual(calls[1].body);
    expect(calls[0].url).toBe(address + "/v1/memory");
    expect(calls[0].init).toMatchObject({
      redirect: "error",
      credentials: "omit",
      method: "POST",
    });
    expect(calls[0].body.consent).toBe("openai-v1");
    expect(Object.keys(calls[0].body.items[0]).sort()).toEqual([
      "id",
      "note",
      "revision",
    ]);
    expect(calls[0].body.items[0].note).toBe("Fikcyjny wpis");
    expect(await sync.pending()).toEqual([]);
  } finally {
    db.close();
  }
});

test("offline withdrawal persists deletion-only access through re-pairing", async () => {
  const { db, sync, options, run, vault, calls } = await fixture();
  try {
    await run("approve");
    const send = options.send;
    options.send = async () => ({ status: 503 });
    await expect(run("withdraw")).rejects.toThrow();
    expect((await memoryChoice(vault)).mode).toBe("removing");
    expect((await sync.pending()).every((c) => c.operation === "delete")).toBe(
      true,
    );
    await forget(vault, owner);
    await vault.save(owner, "b".repeat(64));
    await expect(run("approve")).rejects.toThrow();
    options.send = send;
    await run("resume");
    expect(await memoryChoice(vault)).toBeNull();
    expect(await sync.pending()).toEqual([]);
    expect(calls[2].body.scope).toBe(calls[0].body.scope);
    expect(calls[2].body.operation).toBe("delete");
    expect(calls[2].init.body).not.toContain("note");
    await run("approve");
    expect(calls[4].body.scope).not.toBe(calls[0].body.scope);
  } finally {
    db.close();
  }
});

test("stop before a second batch on cancellation or withdrawal", async () => {
  for (const action of ["cancel", "withdraw"]) {
    const { db, options, run, vault, calls, controller } = await fixture();
    try {
      const send = options.send;
      options.send = async (...args) => {
        if (action === "cancel") controller.abort();
        else await revokeMemory(vault, owner);
        return send(...args);
      };
      await expect(run("approve")).rejects.toThrow();
      expect(calls.length).toBe(1);
    } finally {
      db.close();
    }
  }
});

test("a stale source cannot be sent or rebound to another origin", async () => {
  const { db, options, run, notes, calls, sync } = await fixture();
  try {
    const pending = sync.pending;
    sync.pending = async (limit) => {
      notes.clear();
      return pending(limit);
    };
    await expect(run("approve")).rejects.toThrow("Source changed");
    options.address = "https://elsewhere.local";
    await expect(run("resume")).rejects.toThrow("Different pairing");
    expect(calls).toHaveLength(0);
  } finally {
    db.close();
  }
});

test("revoked pairing stops upload and only permits cleanup after pairing again", async () => {
  const { db, options, run, vault, calls } = await fixture();
  try {
    const send = options.send;
    options.send = async (...args) => {
      await send(...args);
      return { status: 401 };
    };
    await expect(run("approve")).rejects.toThrow("Unconfirmed batch");
    expect(calls).toHaveLength(1);
    expect((await memoryChoice(vault)).mode).toBe("removing");
    await vault.save(owner, "b".repeat(64));
    options.send = send;
    await run("resume");
    expect(calls.slice(1).map((c) => c.body.operation)).toEqual([
      "delete",
      "delete",
    ]);
    expect(await memoryChoice(vault)).toBeNull();
  } finally {
    db.close();
  }
});

test("historical morning edits survive retry without changing future mornings or matching", async () => {
  const { db, options, run, read, notes, calls, sync } = await fixture();
  try {
    notes.clear();
    for (const day of ["2026-12-18", "2026-12-19"]) {
      notes.set(day, {
        ...saved(day),
        updatedAt: new Date(day + "T17:00:00").toISOString(),
      });
    }
    notes.set("2026-12-17", saved("2026-12-17", "12:00:01"));
    notes.set("2026-12-16", {
      ...saved("2026-12-16"),
      updatedAt: new Date("2026-12-17T01:00:00").toISOString(),
    });
    expect(await countNotes(read, options.signal, now)).toMatchObject({
      count: 1,
      includedEdits: ["2026-12-18"],
      excludedLate: ["2026-12-19", "2026-12-17", "2026-12-16"],
    });
    const send = options.send;
    options.send = async () => ({ status: 503 });
    await expect(run("approve")).rejects.toThrow();
    options.send = send;
    expect(await run("resume")).toBe(1);
    expect(await run("resume")).toBe(0);
    expect(calls).toHaveLength(1);
    const [{ id, revision }] = calls[0].body.items;
    expect(await sync.dayFor(id, revision)).toBeUndefined();
    notes.clear();
    await run("resume");
    expect(calls[1].body.operation).toBe("delete");
  } finally {
    db.close();
  }
});
