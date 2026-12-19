import { Database } from "bun:sqlite";
import { createHash, randomBytes } from "node:crypto";

import {
  canSpend,
  localDay,
  reserve,
  type Attempt,
  type Limits,
} from "./limits";

const day = 86_400_000;
const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");

type Usage = {
  model: string;
  promptVersion: string;
  inputTokens: number;
  cachedTokens: number;
  outputTokens: number;
  costNanoUsd: number;
  latencyMs: number;
};

// Content-free validation finding: a rejected draft or a warning on a shown one.
export type FindingRow = {
  promptVersion: string;
  severity?: "rejected" | "warning";
  reason: string;
  section?: "today" | "history";
  sentence?: number;
  source?: string;
  term?: string;
};
// Drop anything that does not look like a local source key or a fixed term.
const keep = (value: string | undefined, pattern: RegExp) =>
  value !== undefined && pattern.test(value) ? value : null;

export function openStore(path: string, clock = Date.now) {
  const db = new Database(path, { create: true, strict: true });
  db.run("PRAGMA busy_timeout = 3000");
  const sweep = () => {
    const now = clock();
    db.run("DELETE FROM usage WHERE recorded_at <= ?", [now - 90 * day]);
    db.run("DELETE FROM attempts WHERE started_at <= ?", [now - 90 * day]);
    db.run("DELETE FROM findings WHERE recorded_at <= ?", [now - 90 * day]);
    db.run("DELETE FROM pairing WHERE expires_at <= ?", [now]);
  };
  try {
    db.transaction(() => {
      const { user_version: version } = db
        .query("PRAGMA user_version")
        .get() as { user_version: number };
      if (version > 5) throw new Error("Unsupported private database version");
      if (version < 1) {
        db.exec(`
          CREATE TABLE pairing (
            slot INTEGER PRIMARY KEY CHECK(slot = 1),
            code_hash TEXT NOT NULL,
            expires_at INTEGER NOT NULL
          );
          CREATE TABLE devices (
            token_hash TEXT PRIMARY KEY NOT NULL,
            paired_at INTEGER NOT NULL
          );
          CREATE TABLE usage (
            recorded_at INTEGER NOT NULL,
            model TEXT NOT NULL,
            prompt_version TEXT NOT NULL,
            input_tokens INTEGER NOT NULL CHECK(input_tokens >= 0),
            cached_tokens INTEGER NOT NULL CHECK(cached_tokens BETWEEN 0 AND input_tokens),
            output_tokens INTEGER NOT NULL CHECK(output_tokens >= 0),
            cost_nano_usd INTEGER NOT NULL CHECK(cost_nano_usd >= 0),
            latency_ms INTEGER NOT NULL CHECK(latency_ms >= 0)
          );
          CREATE INDEX usage_time ON usage(recorded_at);
          PRAGMA user_version = 1;
        `);
      }
      if (version < 2) {
        db.exec(`
          CREATE TABLE attempts (
            request_hash TEXT PRIMARY KEY NOT NULL,
            started_at INTEGER NOT NULL,
            mode TEXT NOT NULL CHECK(mode IN ('automatic','manual')),
            reserved INTEGER NOT NULL CHECK(reserved >= 0)
          );
          PRAGMA user_version = 2;
        `);
      }
      if (version < 3) {
        db.exec(`
          CREATE TABLE rejections (
            recorded_at INTEGER NOT NULL,
            prompt_version TEXT NOT NULL,
            reason TEXT NOT NULL,
            section TEXT CHECK(section IN ('today','history')),
            sentence INTEGER CHECK(sentence >= 0),
            source TEXT,
            term TEXT
          );
          CREATE INDEX rejections_time ON rejections(recorded_at);
          PRAGMA user_version = 3;
        `);
      }
      if (version < 4) {
        db.exec(`
          ALTER TABLE rejections RENAME TO findings;
          ALTER TABLE findings ADD COLUMN severity TEXT NOT NULL DEFAULT 'rejected'
            CHECK(severity IN ('rejected','warning'));
          DROP INDEX rejections_time;
          CREATE INDEX findings_time ON findings(recorded_at);
          PRAGMA user_version = 4;
        `);
      }
      if (version < 5) {
        db.exec(`
          ALTER TABLE attempts RENAME TO report_attempts;
          CREATE TABLE attempts (
            request_hash TEXT PRIMARY KEY NOT NULL,
            started_at INTEGER NOT NULL,
            mode TEXT NOT NULL CHECK(mode IN ('automatic','manual','embedding')),
            reserved INTEGER NOT NULL CHECK(reserved >= 0)
          );
          INSERT INTO attempts SELECT * FROM report_attempts;
          DROP TABLE report_attempts;
          PRAGMA user_version = 5;
        `);
      }
      sweep();
    }).immediate();
  } catch (error) {
    db.close();
    throw error;
  }

  function recordUsage(row: Usage, recordedAt = clock()) {
    const counts = [
      row.inputTokens,
      row.cachedTokens,
      row.outputTokens,
      row.costNanoUsd,
      row.latencyMs,
    ];
    if (
      !counts.every((n) => Number.isSafeInteger(n) && n >= 0) ||
      row.cachedTokens > row.inputTokens
    )
      throw new Error("Invalid usage");
    db.run("INSERT INTO usage VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [
      recordedAt,
      row.model,
      row.promptVersion,
      ...counts,
    ]);
  }

  return {
    sweep,
    close: () => db.close(),
    issueCode() {
      const code = randomBytes(10).toString("hex");
      db.run("INSERT OR REPLACE INTO pairing VALUES (1, ?, ?)", [
        digest(code),
        clock() + 5 * 60_000,
      ]);
      return code;
    },
    pair(code: string) {
      return db
        .transaction(() => {
          const now = clock();
          const consumed = db.run(
            "DELETE FROM pairing WHERE code_hash = ? AND expires_at > ?",
            [digest(code), now],
          );
          if (!consumed.changes) return null;
          const token = randomBytes(32).toString("hex");
          db.run("INSERT INTO devices VALUES (?, ?)", [digest(token), now]);
          return token;
        })
        .immediate();
    },
    accepts(token: string) {
      return !!db
        .query("SELECT 1 FROM devices WHERE token_hash = ?")
        .get(digest(token));
    },
    revokeAll() {
      db.transaction(() => {
        db.run("DELETE FROM pairing");
        db.run("DELETE FROM devices");
      }).immediate();
    },
    recordUsage,
    recordFinding(row: FindingRow, recordedAt = clock()) {
      if (!/^[a-z-]{1,32}$/.test(row.reason)) throw new Error("Invalid reason");
      db.run(
        `INSERT INTO findings
          (recorded_at, prompt_version, reason, section, sentence, source, term, severity)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          recordedAt,
          row.promptVersion,
          row.reason,
          row.section ?? null,
          Number.isSafeInteger(row.sentence) ? row.sentence! : null,
          keep(row.source, /^[A-Za-z0-9.]{1,32}$/),
          keep(row.term, /^[a-z0-9 ._'’+-]{1,32}$/i),
          row.severity ?? "rejected",
        ],
      );
    },
    // Totals and recent findings since a timestamp, for the stats command.
    stats(since: number) {
      const usage = db
        .query(
          `SELECT COUNT(*) AS calls,
            COALESCE(SUM(input_tokens), 0) AS inputTokens,
            COALESCE(SUM(cached_tokens), 0) AS cachedTokens,
            COALESCE(SUM(output_tokens), 0) AS outputTokens,
            COALESCE(SUM(cost_nano_usd), 0) AS costNanoUsd,
            COALESCE(ROUND(AVG(latency_ms)), 0) AS latencyMs
          FROM usage WHERE recorded_at > ?`,
        )
        .get(since) as {
        calls: number;
        inputTokens: number;
        cachedTokens: number;
        outputTokens: number;
        costNanoUsd: number;
        latencyMs: number;
      };
      const open = db
        .query(
          `SELECT COUNT(*) AS attempts, COALESCE(SUM(reserved), 0) AS reservedNanoUsd
          FROM attempts WHERE reserved > 0 AND started_at > ?`,
        )
        .get(since) as { attempts: number; reservedNanoUsd: number };
      const findings = db
        .query(
          `SELECT recorded_at AS recordedAt, prompt_version AS promptVersion,
            severity, reason, section, sentence, source, term
          FROM findings WHERE recorded_at > ?
          ORDER BY recorded_at DESC LIMIT 20`,
        )
        .all(since) as (Required<
        Pick<FindingRow, "promptVersion" | "reason" | "severity">
      > & {
        recordedAt: number;
        section: string | null;
        sentence: number | null;
        source: string | null;
        term: string | null;
      })[];
      const { rejected, warnings } = db
        .query(
          `SELECT COALESCE(SUM(severity = 'rejected'), 0) AS rejected,
            COALESCE(SUM(severity = 'warning'), 0) AS warnings
          FROM findings WHERE recorded_at > ?`,
        )
        .get(since) as { rejected: number; warnings: number };
      const { devices } = db
        .query("SELECT COUNT(*) AS devices FROM devices")
        .get() as { devices: number };
      return { usage, open, rejected, warnings, findings, devices };
    },
    reserve(attempt: Attempt, limits: Limits, estimate: number) {
      return db
        .transaction(() => reserve(db, clock(), attempt, limits, estimate))
        .immediate();
    },
    reserveEmbedding(limits: Limits, estimate: number) {
      return db
        .transaction(() => {
          const now = clock();
          if (!canSpend(db, now, limits, estimate)) return null;
          const hash = randomBytes(32).toString("hex");
          db.run("INSERT INTO attempts VALUES (?,?,'embedding',?)", [
            hash,
            now,
            estimate,
          ]);
          return hash;
        })
        .immediate();
    },
    settle(
      hash: string,
      row: Usage,
      next?: { day: string; limits: Limits; estimate: number },
    ) {
      return db
        .transaction(() => {
          const entry = db
            .query(
              "UPDATE attempts SET reserved=0 WHERE request_hash=? AND reserved>0 RETURNING started_at",
            )
            .get(hash) as { started_at: number } | null;
          if (!entry) throw Error("Unknown or settled attempt");
          recordUsage(row, entry.started_at);
          // Swap the writer reservation for the verifier reservation atomically.
          if (next) {
            const now = clock();
            if (localDay(new Date(now)) !== next.day) return "date" as const;
            if (!canSpend(db, now, next.limits, next.estimate))
              return "budget" as const;
            db.run("UPDATE attempts SET reserved=? WHERE request_hash=?", [
              next.estimate,
              hash,
            ]);
          }
        })
        .immediate();
    },
  };
}

export type PrivateStore = ReturnType<typeof openStore>;
