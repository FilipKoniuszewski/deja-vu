import type { Explain } from "../history/reportChecks";
import { localDay } from "../checkin/morning";
import { paceLabel } from "../health/formatWorkout";
import { pace, positive } from "../training/match";
import type { Index } from "../training/readTraining";
import type { Observation } from "./patterns";

type Pool = {
  activity: string;
  name: string;
  matches: Set<number>;
  same: { id: string; date: number; seconds: number }[];
};

function median(values: number[]) {
  const sorted = values.slice().sort((a, b) => a - b);
  return Math.round(
    (sorted[Math.floor(sorted.length / 2)] +
      sorted[Math.floor((sorted.length - 1) / 2)]) /
      2,
  );
}

// Pair once, before reading outputs. Missing measurements never trigger a
// search for a different partner. One workout per local day on either side.
export async function measuredTraining(
  pool: Pool,
  index: Index,
  signal: AbortSignal,
  explain?: Explain,
): Promise<Observation | undefined> {
  const { activity, name, same, matches } = pool;
  const bike = activity === "Cycling";
  if (signal.aborted) return;
  if (!bike && activity !== "Running" && activity !== "Swimming") {
    explain?.("unsupported");
    return;
  }
  const byId = new Map(index.records.map((w) => [w.id, w]));
  const rows = same.flatMap(({ id, date, seconds }) => {
    const w = byId.get(id);
    return w &&
      w.activity === activity &&
      w.seconds === seconds &&
      new Date(w.start).setHours(0, 0, 0, 0) === date
      ? [{ ...w, date, seconds }]
      : [];
  });
  const others = rows.filter((w) => !matches.has(w.date));
  const candidates = rows
    .filter((w) => matches.has(w.date))
    .flatMap((a) =>
      others.flatMap((b) => {
        const distance = Math.abs(a.seconds - b.seconds) / a.seconds;
        if (
          distance > 0.1 ||
          a.sport !== b.sport ||
          a.indoor !== b.indoor ||
          (activity === "Swimming" && a.swimLocation !== b.swimLocation)
        )
          return [];
        return [{ a, b, distance }];
      }),
    )
    .sort(
      (x, y) =>
        x.distance - y.distance ||
        y.a.start - x.a.start ||
        y.b.start - x.b.start,
    );
  const used = new Set<number>();
  const pairs = candidates.filter(({ a, b }) => {
    if (used.has(a.date) || used.has(b.date)) return false;
    used.add(a.date);
    used.add(b.date);
    return true;
  });
  explain?.("pairs", pairs.length);
  if (pairs.length < 3) return;
  type Row = (typeof rows)[number];
  const output = async (w: Row) => (bike ? index.power(w.id) : pace(w));
  const readings = [];
  for (const { a, b } of pairs) {
    if (signal.aborted) return;
    const [x, y] = await Promise.all([output(a), output(b)]);
    if (!positive(x) || !positive(y)) continue;
    readings.push({ a, b, x, y });
  }
  explain?.(bike ? "power" : "pace", readings.length);
  if (readings.length < 3 || signal.aborted) return;
  const value = (n: number) =>
    bike
      ? n + " W"
      : paceLabel(n) + (activity === "Swimming" ? "/100 m" : "/km");
  const x = median(readings.map((r) => r.x)),
    y = median(readings.map((r) => r.y));
  const heart = [];
  const comparable = readings.filter((r) => Math.abs(r.x - r.y) <= 0.05 * r.x);
  explain?.("effort", comparable.length);
  for (const r of comparable) {
    if (signal.aborted) return;
    const [a, b] = await Promise.all([
      index.averageHR(r.a.id),
      index.averageHR(r.b.id),
    ]);
    if (positive(a) && positive(b)) heart.push({ a, b });
  }
  if (signal.aborted) return;
  explain?.("heart", heart.length);
  const n = readings.length;
  const metric = bike ? "power" : "pace";
  // Editorial cutoffs for the short report, not physiological thresholds.
  let hr = "";
  if (heart.length >= 3) {
    const first = median(heart.map((r) => r.a)),
      second = median(heart.map((r) => r.b));
    if (Math.abs(first - second) >= 3) {
      const count = heart.length === n ? "all " + n : heart.length + " of " + n;
      hr = ` In ${count} pairs at similar ${metric}, median heart rate across workout averages was ${first} vs ${second} bpm.`;
    }
  }
  if (!hr && heart.length >= 3) explain?.("smallHeart");
  if (!hr && Math.abs(x - y) < 0.03 * y) {
    explain?.("small");
    return;
  }
  return {
    body:
      `After similar mornings, your ${n} ${name} had a median ${metric} of ${value(x)} vs ${value(y)} for ${n} ${name} of similar duration on other days.` +
      hr,
    sources: [
      {
        metric: "recorded",
        days: readings.map((r) => localDay(new Date(r.a.date))).sort(),
      },
      {
        metric: "reference",
        days: readings.map((r) => localDay(new Date(r.b.date))).sort(),
      },
    ],
  };
}
