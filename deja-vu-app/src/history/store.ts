import { savedTrainingTopic } from "./reportChecks";
import { reportTrends } from "./reportTrends";
import { readAudit, type Audit } from "./reportAudit";
import { localDay } from "../checkin/morning";
import { shiftDay } from "../health/dayNavigation";
import { readSources, type ReportSources } from "../recall/reportSources";
import { syncSchema } from "../sync/store";
import type { ReportContextV2 } from "../recall/reportContextV2";
import { readMemory, type MemoryCheck } from "../sync/memoryCheck";

export type Vote = "Useful" | "Not useful" | "Dismiss";
type Version = {
  id: string;
  day: string;
  text: string;
  savedAt: number;
  model: string;
  promptVersion: string;
  sources?: ReportSources;
  memory?: MemoryCheck;
  audit?: Audit;
};
export type SavedReport = Version & {
  source: "ai" | "local";
  vote: Vote | null;
};
type Param = string | number;
export interface SQL {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, ...args: Param[]): Promise<{ changes: number }>;
  getAllAsync<T>(sql: string, ...args: Param[]): Promise<T[]>;
}

// Never persist the request, local lookup tables, individual experiences or notes.
function evidence(c: ReportContextV2) {
  const {
    sleepMinutes,
    hrvMs,
    restingBpm,
    scoresOutOfFive,
    previousSevenDays,
  } = c.reference;
  return JSON.stringify({
    version: c.version,
    similarMornings: c.similarMornings,
    recordedSessions: c.recordedSessions,
    reference: {
      sleepMinutes,
      hrvMs,
      restingBpm,
      scoresOutOfFive,
      previousSevenDays,
    },
    laterScores: c.laterCheckIn?.scoresOutOfFive,
    training: c.training,
    nextMorning: c.nextMorning,
    coverage: c.coverage,
  });
}

export async function openHistory(db: SQL) {
  await db.execAsync("PRAGMA secure_delete=ON; PRAGMA foreign_keys=ON;");
  const [schema] = await db.getAllAsync<{ user_version: number }>(
    "PRAGMA user_version",
  );
  if (schema.user_version === 0) {
    await db.execAsync(`
      BEGIN IMMEDIATE;
      CREATE TABLE reports (
        id TEXT PRIMARY KEY NOT NULL, day TEXT NOT NULL, savedAt INTEGER NOT NULL,
        text TEXT NOT NULL, model TEXT NOT NULL, promptVersion TEXT NOT NULL,
        evidence TEXT, vote TEXT CHECK(vote IN ('Useful','Not useful','Dismiss'))
      );
      CREATE INDEX by_day ON reports(day DESC, savedAt DESC);
      PRAGMA user_version=1;
      COMMIT;`);
  }
  if (schema.user_version === 0 || schema.user_version === 1) {
    await db.execAsync(`
      BEGIN IMMEDIATE;
      ${syncSchema}
      PRAGMA user_version=2;
      COMMIT;`);
  }
  if (schema.user_version <= 2) {
    await db.execAsync(`
      BEGIN IMMEDIATE;
      ALTER TABLE reports ADD COLUMN sourceDays TEXT;
      PRAGMA user_version=3;
      COMMIT;`);
  }
  if (schema.user_version <= 3) {
    // All versions saved before v4 were written by AI. A deletion keeps
    // only a cutoff so reopening Daily cannot immediately recreate the entry.
    await db.execAsync(`
      BEGIN IMMEDIATE;
      ALTER TABLE reports ADD COLUMN source TEXT NOT NULL DEFAULT 'ai'
        CHECK(source IN ('ai','local'));
      CREATE TABLE local_deletion (
        singleton INTEGER PRIMARY KEY CHECK(singleton=1), day TEXT NOT NULL, removedAt INTEGER NOT NULL
      );
      CREATE TRIGGER remember_local_deletion AFTER DELETE ON reports
      WHEN OLD.source='local'
      BEGIN
        INSERT INTO local_deletion VALUES(1, OLD.day, ROUND((julianday('now')-2440587.5)*86400000))
        ON CONFLICT(singleton) DO UPDATE SET day=excluded.day,removedAt=excluded.removedAt
        WHERE excluded.day>=local_deletion.day;
      END;
      PRAGMA user_version=4;
      COMMIT;`);
  }
  if (schema.user_version <= 4) {
    // The note memory check of each AI version. Deleted with its report.
    await db.execAsync(`
      BEGIN IMMEDIATE;
      ALTER TABLE reports ADD COLUMN memory TEXT;
      PRAGMA user_version=5;
      COMMIT;`);
  } else if (schema.user_version !== 5)
    throw Error("Unsupported history version");
  return {
    async save(r: Version, c: ReportContextV2) {
      const result = await db.runAsync(
        "INSERT INTO reports(id,day,savedAt,text,model,promptVersion,evidence,sourceDays,memory) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING",
        r.id,
        r.day,
        r.savedAt,
        r.text,
        r.model,
        r.promptVersion,
        evidence(c),
        // The optional decision index follows the same lifecycle as the date links.
        r.sources || r.audit
          ? JSON.stringify({ ...r.sources, audit: r.audit })
          : "",
        r.memory ? JSON.stringify(r.memory) : "",
      );
      if (!result.changes) {
        const [existing] = await db.getAllAsync(
          "SELECT 1 FROM reports WHERE id=? AND day=? AND text=? AND model=? AND promptVersion=?",
          r.id,
          r.day,
          r.text,
          r.model,
          r.promptVersion,
        );
        if (!existing) throw Error("Report version conflict");
      }
    },
    async saveLocal(
      r: Pick<Version, "id" | "day" | "savedAt" | "text">,
      editedAt: number,
    ) {
      const result = await db.runAsync(
        `INSERT INTO reports(id,day,savedAt,text,model,promptVersion,source)
         SELECT ?,?,?,?,'','','local'
         WHERE NOT EXISTS (SELECT 1 FROM reports WHERE day=? AND source='local' AND text=?)
           AND NOT EXISTS (SELECT 1 FROM local_deletion WHERE day=? AND removedAt>=?)`,
        r.id,
        r.day,
        r.savedAt,
        r.text,
        r.day,
        r.text,
        r.day,
        editedAt,
      );
      return result.changes === 1;
    },
    // Daily restores only the AI narrative. Local comparisons are recomputed.
    async latest(day: string) {
      const [row] = await db.getAllAsync<
        Pick<Version, "id" | "text" | "savedAt"> & { sourceDays: string | null }
      >(
        "SELECT id,text,savedAt,sourceDays FROM reports WHERE day=? AND source='ai' ORDER BY savedAt DESC,rowid DESC LIMIT 1",
        day,
      );
      if (!row) return;
      const { sourceDays, ...report } = row;
      const sources = readSources(sourceDays, day);
      return { ...report, ...(sources && { sources }) };
    },
    async recent(reference: number) {
      const rows = await db.getAllAsync<{
        text: string;
        day: string;
        sourceDays: string | null;
      }>(
        "SELECT text,day,sourceDays FROM reports WHERE source='ai' AND day>=? AND day<? ORDER BY day DESC,savedAt DESC,rowid DESC",
        localDay(new Date(shiftDay(reference, -5))),
        localDay(new Date(reference)),
      );
      return rows.map(({ text, day, sourceDays }) => {
        const checks = readAudit(sourceDays)?.training.checks;
        return {
          text,
          topic:
            checks &&
            savedTrainingTopic(checks, readSources(sourceDays, day)?.Training),
        };
      });
    },
    async trends() {
      const rows = await db.getAllAsync<{
        id: string;
        day: string;
        text: string;
        sourceDays: string | null;
      }>(
        `SELECT id,day,text,sourceDays FROM reports
       WHERE rowid IN (
        SELECT (SELECT rowid FROM reports WHERE source='ai' AND day=d.day ORDER BY savedAt DESC,rowid DESC LIMIT 1)
        FROM (SELECT DISTINCT day FROM reports WHERE source='ai' ORDER BY day DESC LIMIT 19) d
       ) ORDER BY day DESC`,
      );
      return reportTrends(rows);
    },
    async list(useful = false, limit = 20): Promise<SavedReport[]> {
      const rows = await db.getAllAsync<
        Omit<SavedReport, "memory" | "audit"> & {
          memory: string | null;
          sourceDays: string | null;
        }
      >(
        "SELECT id,day,savedAt,text,model,promptVersion,source,vote,memory,sourceDays FROM reports WHERE (?=0 OR vote='Useful') ORDER BY day DESC,savedAt DESC,rowid DESC LIMIT ?",
        Number(useful),
        limit,
      );
      return rows.map(({ memory, sourceDays, ...row }) => {
        const check = readMemory(memory);
        const audit = readAudit(sourceDays);
        return {
          ...row,
          ...(check && { memory: check }),
          ...(audit && { audit }),
        };
      });
    },
    async choice(id: string) {
      const [row] = await db.getAllAsync<{ vote: Vote | null }>(
        "SELECT vote FROM reports WHERE id=?",
        id,
      );
      return row?.vote;
    },
    async rate(id: string, vote: Vote) {
      const result = await db.runAsync(
        // Keep the first rating time in the version's optional local metadata.
        // Old clients can still open this database. Never backfill prior votes.
        `UPDATE reports SET vote=?1,
           evidence=CASE WHEN ?1='Useful' THEN evidence ELSE NULL END,
           sourceDays=CASE
             WHEN source='local' OR ?1='Dismiss' THEN sourceDays
             WHEN sourceDays IS NULL OR sourceDays='' THEN json_object('votedAt',?2)
             WHEN json_valid(sourceDays) THEN json_set(sourceDays,'$.votedAt',?2)
             ELSE sourceDays END
         WHERE id=?3 AND vote IS NULL`,
        vote,
        Date.now(),
        id,
      );
      return result.changes === 1;
    },
    async remove(id: string) {
      await db.runAsync("DELETE FROM reports WHERE id=?", id);
    },
    async clear() {
      await db.execAsync("DELETE FROM reports");
    },
  };
}
export type HistoryStore = Awaited<ReturnType<typeof openHistory>>;
