import { Database } from "bun:sqlite";
import { test, expect } from "bun:test";
import { adapter } from "../../__tests__/sqliteAdapter";
import { localDay, makeEntry } from "../../checkin/morning";
import { openHistory } from "../../history/store";
import { saveConsent, readConsent, aiConsent } from "../../pairing/privacy";
import { forget } from "../../pairing/client";
import { tokenKey } from "../../pairing/origin";
import { memoryChoice, revokeMemory } from "../permission";
import { importNotes } from "../import";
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
  const { db, options } = await fixture();
  try {
    const sync = morningSync(adapter(db), options.uuid, async (day) => {
      keys.push(day);
      return entries.get(day) ?? null;
    });
    options.queue = async () => sync;
    expect(await importNotes(options, "approve", new Date(2028, 0, 1))).toBe(2);
    expect(keys.slice(0, -2)).toContain("2027-10-31");
    expect(keys.at(-3)).toBe("2026-12-12");
  } finally {
    db.close();
  }
});

test("preview and report consent never allow imports or create mappings", async () => {
  const { db, sync, options, run, calls } = await fixture();
  try {
    await options.vault.save("reportConsent.live.v2." + owner, "notes");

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

test("a Dev listener on another port indexes every note again in its own collection", async () => {
  const { db, options, run, notes, calls, sync, vault } = await fixture();
  try {
    expect(await run("approve")).toBe(18);
    const removed = localDay(new Date(2026, 11, 14));
    notes.delete(removed);
    await sync.reconcile(removed, +now);
    const before = await memoryChoice(vault);
    const dev = "https://fictional.local:3444";
    await vault.save(tokenKey(dev), "b".repeat(64));
    await saveConsent(dev, vault, aiConsent(true), address);
    expect(await memoryChoice(vault)).toEqual({
      ...before,
      owner: tokenKey(dev),
      mode: "on",
      reindex: true,
    });
    options.address = dev;
    calls.length = 0;
    expect(await run("resume")).toBe(17);
    // The removed note lives only in the previous collection.
    expect(calls.every((c) => c.url === dev + "/v1/memory")).toBe(true);
    expect(calls.every((c) => c.body.operation === "upsert")).toBe(true);
    expect(calls.every((c) => c.body.scope === before.scope)).toBe(true);
    expect(await memoryChoice(vault)).toEqual({
      ...before,
      owner: tokenKey(dev),
    });
    calls.length = 0;
    expect(await run("resume")).toBe(0);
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
  const { db, options, run, notes, calls, sync } = await fixture();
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
    const send = options.send;
    options.send = async () => ({ status: 503 });
    await expect(run("approve")).rejects.toThrow();
    options.send = send;
    expect(await run("resume")).toBe(2);
    expect(await run("resume")).toBe(0);
    expect(calls).toHaveLength(1);
    for (const { id, revision } of calls[0].body.items)
      expect(await sync.dayFor(id, revision)).toBeUndefined();
    notes.clear();
    await run("resume");
    expect(calls[1].body.operation).toBe("delete");
  } finally {
    db.close();
  }
});

test("a one-time import grants no ongoing AI access and one switch withdraws both", async () => {
  const { db, vault, run, calls } = await fixture();
  try {
    await run("approve");
    expect(await readConsent(address, vault)).toEqual(aiConsent(false));
    await saveConsent(address, vault, aiConsent(true));
    expect(await run("resume")).toBe(0);
    await saveConsent(address, vault, aiConsent(false));
    expect(await readConsent(address, vault)).toEqual(aiConsent(false));
    expect((await memoryChoice(vault)).mode).toBe("removing");
    await run("resume");
    expect(calls.slice(2).map((c) => c.body.operation)).toEqual([
      "delete",
      "delete",
    ]);
  } finally {
    db.close();
  }
});

test("offline edits coalesce, lost acknowledgements reuse revisions and history stays readable", async () => {
  const { db, options, run, notes, sync, read } = await fixture();
  try {
    const day = "2026-12-18";
    notes.clear();
    notes.set(day, saved(day));
    const cloud = new Map();
    let writes = 0,
      offline = true,
      drop = true;
    options.send = async (_, init) => {
      if (offline) throw Error("offline");
      const { operation, items } = JSON.parse(init.body);
      for (const { id, revision } of items) {
        if (operation === "delete") cloud.delete(id);
        else if ((cloud.get(id) ?? 0) < revision) {
          cloud.set(id, revision);
          writes++;
        }
      }
      if (drop) {
        drop = false;
        throw Error("lost acknowledgement");
      }
      return { status: 204 };
    };
    await expect(run("approve")).rejects.toThrow("offline");
    await openHistory(adapter(db));
    expect((await read(day)).note).toBe("Fikcyjny wpis");
    expect(db.query("SELECT count(*) AS n FROM reports").get().n).toBe(0);
    notes.set(day, {
      ...saved(day),
      updatedAt: new Date(day + "T09:00:00").toISOString(),
      note: "Korekta",
    });
    offline = false;
    await expect(run("resume")).rejects.toThrow("lost acknowledgement");
    options.queue = async () => morningSync(adapter(db), options.uuid, read);
    expect(await run("resume")).toBe(1);
    expect([...cloud.values()]).toEqual([2]);
    expect(writes).toBe(1);
    offline = true;
    notes.clear();
    await expect(run("resume")).rejects.toThrow("offline");
    expect((await sync.pending())[0].operation).toBe("delete");
    offline = false;
    await run("resume");
    expect(cloud.size).toBe(0);
    expect(await sync.pending()).toEqual([]);
  } finally {
    db.close();
  }
});

test("semantic search gates by local clock, current revisions and permission before sharing notes", async () => {
  const { findMemory } = await import("../recall");
  const { db, vault, notes, sync, run, read, options } = await fixture();
  try {
    notes.clear();
    for (const [d, t] of [
      [17, "14:00:00"],
      [18, "08:00:00"],
      [29, "11:01:00"],
      [30, "08:00:00"],
    ]) {
      const day = "2026-12-" + d;
      notes.set(day, { ...saved(day, t), note: "test " + d });
    }
    await run("approve");
    const rows = await sync.indexed("2026-12-30");
    const ask = (exchange) =>
      findMemory(
        sync,
        read,
        vault,
        address,
        +new Date(2026, 11, 30),
        now,
        "test 30",
        exchange,
        options.signal,
      );
    let calls = 0;
    const send = async (body) => {
      calls++;
      if (body.operation === "search") {
        expect(body.candidates).toHaveLength(1);
        expect(body.candidates[0].id).toBe(rows[2].id);
        expect(JSON.stringify(body)).not.toContain("2026-");
        return { candidates: body.candidates };
      }
      expect(body.candidates).toEqual(["test 18"]);
      return { index: 0 };
    };
    expect(await ask(send)).toBeUndefined();
    expect(calls).toBe(0);
    await saveConsent(address, vault, aiConsent(true));
    // An earlier backend returns no similarity or reasons.
    const check = { outcome: "verified", candidates: [{ day: "2026-12-18" }] };
    expect(await ask(send)).toEqual({
      check,
      source: expect.objectContaining({ note: "test 18" }),
    });
    expect(await ask(async () => ({ candidates: [rows[0]] }))).toBeUndefined();
    expect(
      await ask(async (body) =>
        body.operation === "verify" ? { index: null } : send(body),
      ),
    ).toEqual({ check });
    expect(
      await ask(async (body) => {
        const r = await send(body);
        if (body.operation === "verify") notes.delete("2026-12-18");
        return r;
      }),
    ).toEqual({ check });
  } finally {
    db.close();
  }
});

test("resolve the verified candidate in search order and reject a stale revision", async () => {
  const { findMemory } = await import("../recall");
  const { db, vault, notes, sync, run, read, options } = await fixture();
  try {
    notes.clear();
    for (const [day, note] of [
      ["2026-12-20", "Już nie boję się jeziora."],
      ["2026-12-24", "Boję się ciemnej wody."],
      ["2026-12-30", "Stresuję się pływaniem w ciemnym jeziorze."],
    ]) {
      notes.set(day, { ...saved(day), note });
    }
    await run("approve");
    await saveConsent(address, vault, aiConsent(true));
    const [today, match, conflict] = await sync.indexed(localDay(now));
    const ask = (second) =>
      findMemory(
        sync,
        read,
        vault,
        address,
        +now,
        now,
        notes.get(today.day).note,
        async (body) => {
          if (body.operation === "search") {
            expect(body.candidates.map((c) => c.id)).toEqual([
              match.id,
              conflict.id,
            ]);
            return { candidates: [conflict, second] };
          }
          verified++;
          expect(body.candidates).toEqual([
            notes.get(conflict.day).note,
            notes.get(match.day).note,
          ]);
          return { index: 1 };
        },
        options.signal,
      );
    let verified = 0;
    const { source } = await ask(match);
    expect(localDay(new Date(source.date))).toBe(match.day);
    expect(source.note).toBe(notes.get(match.day).note);
    expect(
      await ask({ ...match, revision: match.revision + 1 }),
    ).toBeUndefined();
    expect(verified).toBe(1);
  } finally {
    db.close();
  }
});

test("a memory check records why the search stopped and what the verifier said", async () => {
  const { findMemory } = await import("../recall");
  const { db, vault, notes, sync, run, read, options } = await fixture();
  try {
    notes.clear();
    for (const [d, t] of [
      [18, "08:00:00"],
      [20, "14:00:00"],
    ]) {
      const day = "2026-12-" + d;
      notes.set(day, { ...saved(day, t), note: "test " + d });
    }
    await run("approve");
    await saveConsent(address, vault, aiConsent(true));
    notes.set("2026-12-30", { ...saved("2026-12-30"), note: "test 30" });
    const ask = (d, exchange = async () => fail()) =>
      findMemory(
        sync,
        read,
        vault,
        address,
        +new Date(2026, 11, d),
        now,
        "test " + d,
        exchange,
        options.signal,
      );
    const fail = () => {
      throw Error("No request expected");
    };
    const skipped = (outcome) => ({ check: { outcome } });
    expect(await ask(20)).toEqual(skipped("late"));
    expect(await ask(18)).toEqual(skipped("no earlier notes"));
    expect(await ask(30)).toEqual(skipped("not indexed"));
    await run("resume");
    expect(await ask(30, async () => ({ candidates: [] }))).toEqual(
      skipped("no candidates"),
    );
    expect(await ask(30, async () => ({}))).toEqual(skipped("failed"));
    const search = (body) => ({
      candidates: body.candidates.map((c) => ({ ...c, score: 0.61234 })),
    });
    expect(
      await ask(30, async (body) =>
        body.operation === "search"
          ? search(body)
          : {
              index: null,
              verdicts: [{ verdict: "other", reason: " Different detail. " }],
            },
      ),
    ).toEqual({
      check: {
        outcome: "verified",
        candidates: [
          {
            day: "2026-12-18",
            score: 0.612,
            verdict: "other",
            reason: "Different detail.",
          },
        ],
      },
    });
    const invalid = await ask(30, async (body) =>
      body.operation === "search"
        ? search(body)
        : { index: 0, verdicts: [{ verdict: "maybe", reason: "?" }] },
    );
    expect(invalid.check.candidates).toEqual([
      { day: "2026-12-18", score: 0.612 },
    ]);
    expect(invalid.source.note).toBe("test 18");
  } finally {
    db.close();
  }
});
