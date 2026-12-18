import { Database } from "bun:sqlite";
import { createHash, randomBytes } from "node:crypto";

import { reserve, type Attempt, type Limits } from "./limits";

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

export function openStore(path: string, clock = Date.now) {
  const db = new Database(path, { create: true, strict: true });
  db.run("PRAGMA busy_timeout = 3000");
  const sweep = () => {
    const now = clock();
    db.run("DELETE FROM usage WHERE recorded_at <= ?", [now - 90 * day]);
    db.run("DELETE FROM attempts WHERE started_at <= ?", [now - 90 * day]);
    db.run("DELETE FROM pairing WHERE expires_at <= ?", [now]);
  };
  try {
    db.transaction(() => {
      const row = db.query("PRAGMA user_version").get() as {
        user_version: number;
      };
      if (row.user_version === 0) {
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
      if (row.user_version === 0 || row.user_version === 1) {
        db.exec(`
          CREATE TABLE attempts (
            request_hash TEXT PRIMARY KEY NOT NULL,
            started_at INTEGER NOT NULL,
            mode TEXT NOT NULL CHECK(mode IN ('automatic','manual')),
            reserved INTEGER NOT NULL CHECK(reserved >= 0)
          );
          PRAGMA user_version = 2;
        `);
      } else if (row.user_version !== 2) {
        throw new Error("Unsupported private database version");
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
    reserve(attempt: Attempt, limits: Limits, estimate: number) {
      return db
        .transaction(() => reserve(db, clock(), attempt, limits, estimate))
        .immediate();
    },
    settle(hash: string, row: Usage) {
      db.transaction(() => {
        const entry = db
          .query(
            "UPDATE attempts SET reserved=0 WHERE request_hash=? AND reserved>0 RETURNING started_at",
          )
          .get(hash) as { started_at: number } | null;
        if (!entry) throw Error("Unknown or settled attempt");
        recordUsage(row, entry.started_at);
      }).immediate();
    },
  };
}

export type PrivateStore = ReturnType<typeof openStore>;
