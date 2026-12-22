import { eligibleMorning, localDay, type Entry } from "../checkin/morning";
import type { SQL } from "../history/store";

// One historical backfill only. Never use late edits for morning matching.
function historicalEdit(
  entry: Entry | null,
  day: string,
  limit: number,
): boolean {
  if (entry?.status !== "saved" || day < "2026-12-12" || day > "2026-12-18")
    return false;
  const noon = +new Date(day + "T12:00:00");
  const saved = Date.parse(entry.recordedAt);
  const edited = Date.parse(entry.updatedAt);
  return (
    saved >= +new Date(day + "T00:00:00") &&
    saved <= edited &&
    edited > noon &&
    edited <= limit &&
    localDay(new Date(edited)) === day
  );
}

function indexable(
  entry: Entry | null,
  day: string,
  limit: number,
  backfill: boolean,
): entry is Extract<Entry, { status: "saved" }> {
  return (
    (backfill && historicalEdit(entry, day, limit)) ||
    eligibleMorning(entry, +new Date(day + "T00:00:00"), limit)
  );
}

// A null day represents a pending deletion. Only its ID and revision survive.
const retire = `day=NULL, recordedAt=NULL, updatedAt=NULL,
  indexedRevision=NULL, revision=revision+1`;

export const syncSchema = `
  CREATE TABLE morning_sync (
    id TEXT PRIMARY KEY NOT NULL,
    day TEXT UNIQUE,
    recordedAt TEXT,
    updatedAt TEXT,
    revision INTEGER NOT NULL CHECK(revision > 0),
    indexedRevision INTEGER,
    CHECK (
      (day IS NULL AND recordedAt IS NULL AND updatedAt IS NULL AND indexedRevision IS NULL)
      OR (day IS NOT NULL AND recordedAt IS NOT NULL AND updatedAt IS NOT NULL
          AND indexedRevision IS NOT NULL AND indexedRevision BETWEEN 0 AND revision)
    )
  );
  CREATE TRIGGER replace_morning BEFORE INSERT ON morning_sync
  BEGIN
    UPDATE morning_sync SET ${retire}
      WHERE day=NEW.day AND recordedAt<>NEW.recordedAt;
  END;`;

type Change = {
  id: string;
  revision: number;
  operation: "upsert" | "delete";
};

export function morningSync(
  db: SQL,
  uuid: () => string,
  read: (day: string) => Promise<Entry | null>,
) {
  // Queue reads too, so a delayed Keychain result cannot overwrite a newer one.
  let tail = Promise.resolve();
  function serialize(work: () => Promise<void>) {
    const next = tail.then(work);
    tail = next.catch(() => {});
    return next;
  }

  return {
    // The caller must establish consent before scheduling any reconciliation.
    reconcile(day: string, limit = Infinity, backfill = false) {
      return serialize(async () => {
        const date = new Date(day + "T00:00:00");
        if (!Number.isFinite(+date) || localDay(date) !== day)
          throw Error("Invalid local day");
        const entry = await read(day);
        if (!indexable(entry, day, limit, backfill) || !entry.note.trim()) {
          await db.runAsync(
            `UPDATE morning_sync SET ${retire} WHERE day=?`,
            day,
          );
          return;
        }
        // The trigger retires a replaced source in this same atomic statement.
        await db.runAsync(
          `INSERT INTO morning_sync(id,day,recordedAt,updatedAt,revision,indexedRevision)
           VALUES(?,?,?,?,1,0)
           ON CONFLICT(day) DO UPDATE SET updatedAt=excluded.updatedAt, revision=revision+1
           WHERE updatedAt<>excluded.updatedAt`,
          uuid(),
          day,
          entry.recordedAt,
          entry.updatedAt,
        );
      });
    },
    // A new collection starts empty. Upload every current note again and drop
    // removals that only the previous collection could apply.
    restart() {
      return serialize(async () => {
        await db.runAsync("DELETE FROM morning_sync WHERE day IS NULL");
        await db.runAsync(
          "UPDATE morning_sync SET indexedRevision=0 WHERE day IS NOT NULL",
        );
      });
    },
    withdraw() {
      return serialize(async () => {
        await db.runAsync(
          `UPDATE morning_sync SET ${retire} WHERE day IS NOT NULL`,
        );
      });
    },
    async pending(limit = 50) {
      await tail;
      if (!Number.isSafeInteger(limit) || limit < 1)
        throw Error("Invalid batch size");
      return db.getAllAsync<Change>(
        `SELECT id, revision, CASE WHEN day IS NULL THEN 'delete' ELSE 'upsert' END AS operation
         FROM morning_sync WHERE day IS NULL OR revision>indexedRevision
         ORDER BY day IS NOT NULL, rowid LIMIT ?`,
        limit,
      );
    },
    async acknowledge(change: Change) {
      const result =
        change.operation === "delete"
          ? await db.runAsync(
              "DELETE FROM morning_sync WHERE id=? AND day IS NULL AND revision=?",
              change.id,
              change.revision,
            )
          : await db.runAsync(
              `UPDATE morning_sync SET indexedRevision=?
             WHERE id=? AND day IS NOT NULL AND indexedRevision<? AND revision>=?`,
              change.revision,
              change.id,
              change.revision,
              change.revision,
            );
      return result.changes === 1;
    },
    async noteFor(change: Change, backfill = false) {
      await tail;
      const [row] = await db.getAllAsync<{
        day: string;
        recordedAt: string;
        updatedAt: string;
      }>(
        `SELECT day,recordedAt,updatedAt FROM morning_sync
         WHERE id=? AND revision=? AND indexedRevision<revision`,
        change.id,
        change.revision,
      );
      if (!row || change.operation !== "upsert") return null;
      const entry = await read(row.day);
      if (
        !indexable(entry, row.day, Infinity, backfill) ||
        entry.recordedAt !== row.recordedAt ||
        entry.updatedAt !== row.updatedAt
      )
        return null;
      return entry.note.trim() || null;
    },
    async indexed(through: string) {
      await tail;
      return db.getAllAsync<{
        id: string;
        day: string;
        revision: number;
        recordedAt: string;
        updatedAt: string;
      }>(
        "SELECT id,day,revision,recordedAt,updatedAt FROM morning_sync WHERE day<=? AND indexedRevision=revision ORDER BY day DESC",
        through,
      );
    },
    // The day never belongs in the transport payload. Resolve only current revisions.
    async dayFor(
      id: string,
      revision: number,
      purpose: "match" | "upload" = "match",
    ) {
      await tail;
      const [row] = await db.getAllAsync<{ day: string; updatedAt: string }>(
        `SELECT day,updatedAt FROM morning_sync WHERE id=? AND revision=? AND day IS NOT NULL
         AND (indexedRevision<revision)=?`,
        id,
        revision,
        Number(purpose === "upload"),
      );
      if (
        row &&
        purpose === "match" &&
        Date.parse(row.updatedAt) > +new Date(row.day + "T12:00:00")
      )
        return undefined;
      return row?.day;
    },
  };
}
