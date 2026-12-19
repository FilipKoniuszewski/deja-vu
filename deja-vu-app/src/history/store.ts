import { readSources, type ReportSources } from "../recall/reportSources";
import { syncSchema } from "../sync/store";
import type { ReportContextV2 } from "../recall/reportContextV2";

export type Vote = "Useful" | "Not useful" | "Dismiss";
export type Version = {
  id: string;
  day: string;
  text: string;
  savedAt: number;
  model: string;
  promptVersion: string;
  sources?: ReportSources;
};
export type SavedReport = Version & { vote: Vote | null };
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
  } else if (schema.user_version !== 3)
    throw Error("Unsupported history version");
  return {
    async save(r: Version, c: ReportContextV2) {
      const result = await db.runAsync(
        "INSERT INTO reports(id,day,savedAt,text,model,promptVersion,evidence,sourceDays) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING",
        r.id,
        r.day,
        r.savedAt,
        r.text,
        r.model,
        r.promptVersion,
        evidence(c),
        r.sources ? JSON.stringify(r.sources) : "",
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
    async latest(day: string) {
      const [row] = await db.getAllAsync<
        Pick<Version, "id" | "text" | "savedAt"> & { sourceDays: string | null }
      >(
        "SELECT id,text,savedAt,sourceDays FROM reports WHERE day=? ORDER BY savedAt DESC,rowid DESC LIMIT 1",
        day,
      );
      if (!row) return;
      const { sourceDays, ...report } = row;
      const sources = readSources(sourceDays, day);
      return { ...report, ...(sources && { sources }) };
    },
    list(useful = false, limit = 20) {
      return db.getAllAsync<SavedReport>(
        "SELECT id,day,savedAt,text,model,promptVersion,vote FROM reports WHERE (?=0 OR vote='Useful') ORDER BY day DESC,savedAt DESC,rowid DESC LIMIT ?",
        Number(useful),
        limit,
      );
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
        "UPDATE reports SET vote=?, evidence=CASE WHEN ?='Useful' THEN evidence ELSE NULL END WHERE id=? AND vote IS NULL",
        vote,
        vote,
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
