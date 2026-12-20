import type { Database } from "bun:sqlite";
import { createHash } from "node:crypto";

export type Limits = {
  automatic: number;
  manual: number;
  monthlyNanoUsd: number;
};

export function reportLimits(env: Record<string, string | undefined>): Limits {
  function read(key: string, fallback: number, scale = 1) {
    const value = env[key];
    if (value === undefined) return fallback * scale;
    const digits = scale === 1 ? 0 : 9;
    const [whole, fraction = ""] = value.split(".");
    const scaled = Number(whole + fraction.padEnd(digits, "0"));
    if (
      !/^\d+(\.\d+)?$/.test(value) ||
      fraction.length > digits ||
      !Number.isSafeInteger(scaled)
    )
      throw Error("Invalid " + key);
    return scaled;
  }
  function daily(key: string, fallback: number) {
    return env[key] === "unlimited" ? Infinity : read(key, fallback);
  }
  return {
    automatic: daily("REPORT_DAILY_AUTO", 1),
    manual: daily("REPORT_DAILY_MANUAL", 4),
    monthlyNanoUsd: read("REPORT_MONTHLY_USD", 5, 1e9),
  };
}

export type Attempt = { id: string; mode: "automatic" | "manual"; day: string };

export function localDay(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

// Run inside an immediate transaction. A lost provider response leaves the
// estimate reserved, including across server restarts.
export function reserve(
  db: Database,
  now: number,
  attempt: Attempt,
  limits: Limits,
  estimate: number,
) {
  const date = new Date(now);
  if (attempt.day !== localDay(date)) return "date";
  const hash = createHash("sha256").update(attempt.id).digest("hex");
  if (db.query("SELECT 1 FROM attempts WHERE request_hash=?").get(hash))
    return "duplicate";
  const midnight = new Date(date).setHours(0, 0, 0, 0);

  const count = db
    .query(
      "SELECT count(*) AS n FROM attempts WHERE started_at >= ? AND mode=?",
    )
    .get(midnight, attempt.mode) as { n: number };
  if (count.n >= limits[attempt.mode]) return "daily";
  if (!canSpend(db, now, limits, estimate)) return "budget";
  db.run("INSERT INTO attempts VALUES (?,?,?,?)", [
    hash,
    now,
    attempt.mode,
    estimate,
  ]);
  return { hash };
}

export function canSpend(
  db: Database,
  now: number,
  limits: Limits,
  estimate: number,
) {
  const monthStart = new Date(now);
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const budget = db
    .query(
      `SELECT
 (SELECT coalesce(sum(cost_nano_usd),0) FROM usage WHERE recorded_at>=?) +
 (SELECT coalesce(sum(reserved),0) FROM attempts WHERE started_at>=?) AS spent`,
    )
    .get(+monthStart, +monthStart) as { spent: number };
  if (
    !Number.isSafeInteger(estimate) ||
    estimate <= 0 ||
    budget.spent + estimate > limits.monthlyNanoUsd
  )
    return false;
  return true;
}
