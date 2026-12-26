import { Database } from "bun:sqlite";
import { expect, setSystemTime, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { noteTrialContext } from "../../../scripts/reportNotes";
import { openHistory } from "../store";
import { adapter } from "../../__tests__/sqliteAdapter";
const report = {
  id: "one",
  day: "2026-03-17",
  savedAt: 1,
  model: "fictional",
  promptVersion: "v2",
  text: "A short night.",
};
test("SQLite retains immutable versions across launches, isolates votes and deletes linked evidence", async () => {
  const dir = mkdtempSync(join(tmpdir(), "history-"));
  const path = join(dir, "fictional.db");
  let db = new Database(path);
  try {
    const history = await openHistory(adapter(db));
    const context = noteTrialContext("twoSessions", true);
    const late = noteTrialContext("lateEdit", true);
    await history.save(report, context);
    await history.save(report, context);
    await expect(
      history.save({ ...report, text: "different" }, context),
    ).rejects.toThrow();
    for (const [id, savedAt] of [
      ["two", 2],
      ["three", 3],
    ])
      await history.save({ ...report, id, savedAt }, late);
    const evidence = db.query("SELECT evidence FROM reports").all();
    for (const row of evidence) {
      expect(row.evidence).not.toMatch(
        /"note"|trudno|Interwały|poczułem|fictional-run/,
      );
      expect(JSON.parse(row.evidence).version).toBe(2);
    }
    expect(await history.choice("one")).toBeNull();
    expect(await history.rate("one", "Useful")).toBe(true);
    expect(await history.rate("one", "Dismiss")).toBe(false);
    await history.rate("two", "Not useful");
    await history.rate("three", "Dismiss");
    db.close();
    db = new Database(path);
    const reopened = await openHistory(adapter(db));
    expect(await reopened.latest(report.day)).toEqual({
      id: "three",
      savedAt: 3,
      text: report.text,
    });
    expect(await reopened.latest("2026-03-18")).toBeUndefined();
    expect((await reopened.list()).map((r) => r.vote)).toEqual([
      "Dismiss",
      "Not useful",
      "Useful",
    ]);
    expect(await reopened.list(true)).toEqual([
      { ...report, source: "ai", vote: "Useful" },
    ]);
    expect(
      db.query("SELECT id FROM reports WHERE evidence IS NOT NULL").all(),
    ).toEqual([{ id: "one" }]);
    await reopened.remove("one");
    expect(await reopened.choice("one")).toBeUndefined();
    expect(await reopened.list(true)).toEqual([]);
    expect((await reopened.list()).length).toBe(2);
    await reopened.remove("three");
    expect((await reopened.latest(report.day)).id).toBe("two");
    await reopened.clear();
    expect(await reopened.latest(report.day)).toBeUndefined();
    expect(await reopened.list()).toEqual([]);
    expect(await reopened.rate("three", "Useful")).toBe(false);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("only the first explicit AI rating dates its version and preserves comparison evidence", async () => {
  const db = new Database(":memory:");
  try {
    const history = await openHistory(adapter(db));
    const context = noteTrialContext("twoSessions", true);
    const sources = {
      Training: [
        { metric: "ratedMatch", days: ["2026-03-12"] },
        { metric: "ratedOther", days: ["2026-03-13"] },
      ],
    };
    const audit = {
      training: {
        reason: "verified",
        checks: [{ code: "cycling" }, { code: "measured" }],
      },
      recovery: { reason: "omitted" },
      familiar: { reason: "omitted" },
    };
    const metadata = db.query("SELECT sourceDays FROM reports WHERE id=?");
    const read = (id) => JSON.parse(metadata.get(id).sourceDays);
    await history.save({ ...report, audit, sources }, context);
    await history.save({ ...report, id: "two", savedAt: 2 }, context);
    await history.save({ ...report, id: "three", savedAt: 3, audit }, context);
    expect(read("one")).toEqual({ ...sources, audit });

    const first = +new Date("2026-03-18T08:30:00");
    setSystemTime(first);
    expect(await history.rate("one", "Useful")).toBe(true);
    setSystemTime(first + 1000);
    expect(await history.rate("two", "Not useful")).toBe(true);
    expect(await history.rate("three", "Dismiss")).toBe(true);
    const reopened = await openHistory(adapter(db));
    expect(await reopened.rate("one", "Not useful")).toBe(false);
    expect(await reopened.rate("three", "Useful")).toBe(false);
    expect(read("one")).toEqual({ ...sources, audit, votedAt: first });
    expect(read("two")).toEqual({ votedAt: first + 1000 });
    expect(read("three")).toEqual({ audit });
    expect(await reopened.recent(first)).toContainEqual({
      text: report.text,
      topic: "cycling/difficulty",
    });
    await reopened.remove("one");
    expect(metadata.get("one")).toBeNull();
    expect(read("two")).toEqual({ votedAt: first + 1000 });
  } finally {
    setSystemTime();
    db.close();
  }
});

test("upgrade v2 without guessing old sources and keep dates tied to the saved version", async () => {
  const db = new Database(":memory:");
  try {
    db.exec(`CREATE TABLE reports(id TEXT PRIMARY KEY,day TEXT,savedAt INTEGER,
      text TEXT,model TEXT,promptVersion TEXT,evidence TEXT,vote TEXT);
      INSERT INTO reports VALUES('old','2026-03-17',0,'Earlier','test','v2','{}','Useful');
      PRAGMA user_version=2;`);
    const history = await openHistory(adapter(db));
    expect((await history.latest(report.day)).sources).toBeUndefined();
    const sources = {
      Training: [{ metric: "training", days: ["2026-03-13", "2026-03-13"] }],
    };
    await history.save(
      { ...report, sources },
      noteTrialContext("twoSessions", true),
    );
    const reopened = await openHistory(adapter(db));
    expect((await reopened.latest(report.day)).sources).toEqual(sources);
    await reopened.remove(report.id);
    expect(await reopened.latest(report.day)).toEqual({
      id: "old",
      text: "Earlier",
      savedAt: 0,
    });
    expect(await reopened.choice("old")).toBe("Useful");
  } finally {
    db.close();
  }
});

test("v4 migration keeps each version's memory check until the report is deleted", async () => {
  const db = new Database(":memory:");
  try {
    db.exec(`CREATE TABLE reports(id TEXT PRIMARY KEY,day TEXT,savedAt INTEGER,
      text TEXT,model TEXT,promptVersion TEXT,evidence TEXT,vote TEXT,sourceDays TEXT,
      source TEXT NOT NULL DEFAULT 'ai');
      INSERT INTO reports VALUES('old','2026-03-16',1,'Earlier','test','v2','{}',NULL,NULL,'ai');
      PRAGMA user_version=4;`);
    const history = await openHistory(adapter(db));
    const context = noteTrialContext("twoSessions", true);
    const memory = {
      outcome: "verified",
      candidates: [
        {
          day: "2026-03-02",
          score: 0.58,
          verdict: "conflict",
          reason: "The earlier soreness had already eased.",
        },
      ],
    };
    await history.save({ ...report, memory }, context);
    await history.save(
      { ...report, id: "two", savedAt: 2, memory: { outcome: "late" } },
      context,
    );
    await history.rate("one", "Not useful");
    const reopened = await openHistory(adapter(db));
    expect(
      (await reopened.list()).map((r) => [r.id, r.memory, r.vote]),
    ).toEqual([
      ["two", { outcome: "late" }, null],
      ["one", memory, "Not useful"],
      ["old", undefined, null],
    ]);
    expect(await reopened.rate("old", "Not useful")).toBe(true);
    const old = db.query("SELECT sourceDays FROM reports WHERE id='old'").get();
    expect(JSON.parse(old.sourceDays)).toEqual({ votedAt: expect.any(Number) });
    await reopened.remove("one");
    expect(
      db
        .query(
          "SELECT count(*) AS n FROM reports WHERE memory LIKE '%soreness%'",
        )
        .get().n,
    ).toBe(0);
  } finally {
    db.close();
  }
});

test("v3 migration separates local summaries from AI restore, feedback and deletion", async () => {
  const db = new Database(":memory:");
  try {
    db.exec(`CREATE TABLE reports(id TEXT PRIMARY KEY,day TEXT,savedAt INTEGER,
      text TEXT,model TEXT,promptVersion TEXT,evidence TEXT,vote TEXT,sourceDays TEXT);
      INSERT INTO reports VALUES('old','2026-03-17',1,'Earlier','test','v2','{}','Useful',NULL);
      PRAGMA user_version=3;`);
    const history = await openHistory(adapter(db));
    const local = {
      id: "local",
      day: report.day,
      text: "3 similar mornings",
      savedAt: 2,
    };
    expect(await history.saveLocal(local, 1)).toBe(true);
    const reopened = await openHistory(adapter(db));
    expect(await reopened.saveLocal({ ...local, id: "copy" }, 1)).toBe(false);
    expect((await reopened.list()).map((r) => r.source)).toEqual([
      "local",
      "ai",
    ]);
    expect((await reopened.latest(report.day)).id).toBe("old");
    expect(await reopened.rate(local.id, "Useful")).toBe(true);
    expect(await reopened.list(true)).toHaveLength(2);
    expect(await reopened.rate("old", "Useful")).toBe(false);
    expect(
      db
        .query("SELECT count(*) AS n FROM reports WHERE sourceDays IS NOT NULL")
        .get().n,
    ).toBe(0);
    expect(
      db.query("SELECT evidence FROM reports WHERE id='local'").get().evidence,
    ).toBeNull();
    await reopened.remove("old");
    expect(await reopened.latest(report.day)).toBeUndefined();
    const updated = { ...local, id: "new", text: "4 similar mornings" };
    expect(await reopened.saveLocal(updated, 2)).toBe(true);
    await reopened.remove(updated.id);
    expect(await reopened.saveLocal(updated, 2)).toBe(false);
    expect(await reopened.list()).toHaveLength(1);
    await reopened.clear();
    expect(await reopened.list()).toEqual([]);
    expect(await reopened.saveLocal(local, 1)).toBe(false);
    expect(await reopened.saveLocal({ ...local, day: "2026-03-18" }, 0)).toBe(
      true,
    );
  } finally {
    db.close();
  }
});

test("recent uses five prior calendar days without vote or same-day bias", async () => {
  const db = new Database(":memory:");
  try {
    const history = await openHistory(adapter(db));
    const audit = {
      training: {
        reason: "verified",
        checks: [
          { code: "swimming" },
          { code: "spread" },
          { code: "measured" },
        ],
      },
      recovery: { reason: "omitted" },
      familiar: { reason: "omitted" },
    };
    for (const day of ["2026-03-24", "2026-03-25", "2026-03-29", "2026-03-30"])
      await history.save(
        {
          ...report,
          day,
          id: day,
          text: day,
          audit: day === "2026-03-29" ? audit : undefined,
        },
        noteTrialContext("twoSessions", true),
      );
    const read = () => history.recent(+new Date("2026-03-30T00:00:00"));
    expect(await read()).toEqual([
      { text: "2026-03-29", topic: "swimming/spread" },
      { text: "2026-03-25" },
    ]);
    await history.remove("2026-03-29");
    expect(await read()).toEqual([{ text: "2026-03-25" }]);
  } finally {
    db.close();
  }
});

test("section decisions survive feedback with their version and contain no discarded text", async () => {
  const { auditReport, readAudit } = await import("../reportAudit");
  const db = new Database(":memory:");
  try {
    const history = await openHistory(adapter(db));
    const context = noteTrialContext("twoSessions", true);
    context.coverage.ratedSessions = 2;
    const raw = {
      trace: {
        training: "unavailable",
        recovery: "rejected",
        familiar: "omitted",
        note: "private",
      },
    };
    const audit = auditReport(
      raw,
      context,
      "Today",
      "Today\n\nSomething familiar\nDate\nOne day.",
    );
    expect(audit).toEqual({
      training: { reason: "insufficient" },
      recovery: { reason: "rejected" },
      familiar: { reason: "omitted", local: "added" },
    });
    expect(
      readAudit('{"audit":{"training":{"reason":"private"}}}'),
    ).toBeUndefined();
    await history.save({ ...report, audit }, context);
    await history.rate(report.id, "Dismiss");
    expect((await history.list())[0].audit).toEqual(audit);
    expect(
      db.query("SELECT sourceDays FROM reports").get().sourceDays,
    ).not.toContain("private");
    await history.remove(report.id);
    expect(await history.list()).toEqual([]);
  } finally {
    db.close();
  }
});

test("report trends count the latest AI version per day, ignore votes and recompute after deletion", async () => {
  const db = new Database(":memory:");
  try {
    const history = await openHistory(adapter(db));
    const context = noteTrialContext("twoSessions", true);
    const training = "Today\n\nTraining\nRated rides.";
    const audit = {
      training: { reason: "verified" },
      recovery: { reason: "rejected" },
      familiar: { reason: "unavailable" },
    };
    await history.save({ ...report, text: training }, context);
    await history.save(
      {
        ...report,
        id: "newer",
        text: "Today\n\nRecovery\nPaired readings.",
        savedAt: 5,
      },
      context,
    );
    expect(await history.trends()).toBeUndefined();
    await history.save(
      { ...report, id: "next", day: "2026-03-22", text: training, audit },
      context,
    );
    await history.rate("one", "Useful");
    await history.saveLocal(
      { id: "local", day: "2026-03-23", text: training, savedAt: 10 },
      5,
    );
    expect(await history.trends()).toEqual({
      id: "next",
      days: 2,
      training: 1,
      recovery: 1,
      memories: 0,
      repeats: 0,
      checked: 1,
      filtered: 1,
      comparison: { completed: 0, deadline: 0, failed: 0 },
      withTopic: 0,
      distinctTopics: 0,
      bothSourced: 0,
      additionalDates: 0,
    });
    await history.remove("newer");
    expect((await history.trends()).repeats).toBe(1);
    await history.clear();
    expect(await history.trends()).toBeUndefined();
  } finally {
    db.close();
  }
});
