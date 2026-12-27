import type { Explain } from "../history/reportChecks";
import { localDay } from "../checkin/morning";
import { paceLabel } from "../health/formatWorkout";
import { pace, positive } from "../training/match";
import type { Index } from "../training/readTraining";
import type { Observation } from "./patterns";
import { historicalFeedback, savedRating } from "./trainingSummary";
import type { Feedback } from "../checkin/workout";

export type RatingRead = (id: string) => Promise<Feedback | null>;
type Pool = {
  reference: number;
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

// Editorial cutoffs for the short report, not physiological thresholds.
function heartContrast(pairs: { a: number; b: number }[]) {
  if (pairs.length < 3) return;
  const first = median(pairs.map((r) => r.a));
  const second = median(pairs.map((r) => r.b));
  const delta = first - second;
  if (Math.abs(delta) >= 3) return { first, second, delta };
}

// Pair once, before reading outputs. Missing measurements never trigger a
// search for a different partner. One workout per local day on either side.
export async function measuredTraining(
  pool: Pool,
  index: Index,
  signal: AbortSignal,
  explain?: Explain,
  ratings?: RatingRead,
): Promise<
  | (Observation & {
      distribution: boolean;
      pairedRatings?: boolean;
      heartSpread?: Observation;
    })
  | undefined
> {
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
  // Session order breaks duration ties without reading outcomes or excluding
  // a day just because a prior sport is missing.
  const prior = new Map<number, Index["records"]>();
  for (const w of index.records) {
    const date = new Date(w.start).setHours(0, 0, 0, 0);
    if (w.end <= w.start || w.end > pool.reference) continue;
    const day = prior.get(date) ?? [];
    day.push(w);
    prior.set(date, day);
  }
  const previous = new Map(
    rows.map((w) => [
      w.id,
      prior
        .get(w.date)
        ?.filter((x) => x.end <= w.start)
        .sort((a, b) => b.end - a.end)[0]?.sport,
    ]),
  );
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
        return [
          {
            a,
            b,
            distance,
            differentOrder: Number(previous.get(a.id) !== previous.get(b.id)),
          },
        ];
      }),
    )
    .sort(
      (x, y) =>
        x.distance - y.distance ||
        x.differentOrder - y.differentOrder ||
        y.a.start - x.a.start ||
        y.b.start - x.b.start,
    );
  // Keep the closest pairs unless moving a partner admits another day.
  // Search only by date and duration before looking at any measurements.
  type Pair = (typeof candidates)[number];
  const options = new Map<number, Pair[]>();
  const paired = new Map<number, Pair>();
  const taken = new Set<number>();
  for (const pair of candidates) {
    const { a, b } = pair;
    const list = options.get(a.date) ?? [];
    list.push(pair);
    options.set(a.date, list);
    if (!taken.has(a.date) && !paired.has(b.date)) {
      paired.set(b.date, pair);
      taken.add(a.date);
    }
  }
  function place(date: number, visited: Set<number>): boolean {
    const list = options.get(date)!;
    const free = list.find((pair) => !paired.has(pair.b.date));
    if (free) {
      paired.set(free.b.date, free);
      return true;
    }
    for (const pair of list) {
      const other = pair.b.date;
      if (visited.has(other)) continue;
      visited.add(other);
      if (place(paired.get(other)!.a.date, visited)) {
        paired.set(other, pair);
        return true;
      }
    }
    return false;
  }
  for (const date of options.keys())
    if (!taken.has(date)) place(date, new Set());
  const pairs = [...paired.values()];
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
    if (positive(a) && positive(b)) heart.push({ a, b, pair: r });
  }
  if (signal.aborted) return;
  explain?.("heart", heart.length);
  const n = readings.length;
  const metric = bike ? "power" : "pace";
  const hr = heartContrast(heart);
  if (!hr && heart.length >= 3) explain?.("smallHeart");
  // Only a joint HR claim requires HR coverage. Otherwise every pair
  // with comparable output belongs in the rating coverage denominator.
  const eligible = hr ? heart.map((r) => r.pair) : comparable;
  if (ratings && eligible.length >= 3) {
    // Read feedback only for the frozen pairs. Both answers must have
    // been recorded after the workout and last edited before this morning.
    let incompleteRatings = false;
    const difficulty = async (w: Row) => {
      const f = await ratings(w.id).catch(() => {
        incompleteRatings = true;
        return null;
      });
      return savedRating(historicalFeedback(f, w.end, pool.reference))
        ?.difficulty;
    };
    const rated = [];
    for (const pair of eligible) {
      if (signal.aborted) return;
      const [a, b] = await Promise.all([
        difficulty(pair.a),
        difficulty(pair.b),
      ]);
      if (a && b) rated.push({ pair, first: a, second: b });
    }
    if (incompleteRatings) explain?.("ratingRead");
    const count = rated.length;
    if (signal.aborted) return;
    if (count < 3 || count * 2 < eligible.length) {
      explain?.("ratingSparse");
    } else {
      const harder = "Harder than expected";
      const left = rated.filter((r) => r.first === harder).length;
      const right = rated.filter((r) => r.second === harder).length;
      const sample = `${count} pairs of ${name} with similar duration and average ${metric}`;
      let context = `You rated ${sample}.`;
      if (hr) {
        const selected = new Set(rated.map((r) => r.pair));
        const subset = heartContrast(heart.filter((r) => selected.has(r.pair)));
        // A rated subset cannot reverse the broader HR comparison.
        context =
          subset && subset.delta * hr.delta > 0
            ? `Across ${sample}, median workout HR was ${subset.first} bpm after similar mornings vs ${subset.second} bpm on other days.`
            : "";
      }
      if (left === right) explain?.("ratingTied");
      else if (!context) explain?.("ratingConflict");
      else {
        explain?.("ratingQualified");
        const felt = (hard: number) =>
          hard
            ? `${hard} of ${count} felt harder than expected`
            : `all ${count} felt as expected or easier`;
        return {
          body: `${context} After similar mornings, ${felt(left)}. On other days, ${felt(right)}.`,
          distribution: false,
          pairedRatings: true,
          sources: [
            {
              metric: "ratedMatch",
              days: rated.map((r) => localDay(new Date(r.pair.a.date))).sort(),
            },
            {
              metric: "ratedOther",
              days: rated.map((r) => localDay(new Date(r.pair.b.date))).sort(),
            },
          ],
        };
      }
    }
  }
  const distribution = !hr && Math.abs(x - y) < 0.03 * y;
  let body: string;
  if (distribution) {
    // A close median alone hides variation. With twice the minimum sample,
    // report the actual pair counts, even when individual results vary.
    if (n < 6) {
      explain?.("small");
      return;
    }
    explain?.("spread");
    const count = comparable.length;
    const metricName = bike
      ? "cycling power"
      : activity === "Swimming"
        ? "swim pace"
        : "running pace";
    const typical =
      x === y
        ? `Median ${metricName} was ${value(x)} both after similar mornings and on other days.`
        : `Median ${metricName} was ${value(x)} after similar mornings vs ${value(y)} on other days.`;
    const pairs = count === 0 || count === n ? `all ${n}` : `${count} of ${n}`;
    const difference = count === 0 ? "more than 5%" : "at most 5%";
    body =
      typical +
      ` ${bike ? "Power" : "Pace"} differed by ${difference} in ${pairs} duration-matched pairs.`;
  } else {
    body = `After similar mornings, your ${n} ${name} had a median ${metric} of ${value(x)} vs ${value(y)} for ${n} ${name} of similar duration on other days.`;
    if (hr) {
      const count = heart.length === n ? "all " + n : heart.length + " of " + n;
      body += ` In ${count} pairs at similar average ${metric}, median heart rate across workout averages was ${hr.first} vs ${hr.second} bpm.`;
    }
  }
  // Describe both directions, including near ties. Keep the denominator
  // and source dates confined to the same pairs. No new HealthKit reads.
  let heartSpread: Observation | undefined;
  if (distribution && heart.length >= 6 && heart.length * 2 >= n) {
    const higher = heart.filter(({ a, b }) => a - b >= 3).length;
    const lower = heart.filter(({ a, b }) => b - a >= 3).length;
    const near = heart.length - higher - lower;
    const count = (n: number) => (n === heart.length ? "all " + n : String(n));
    const parts: string[] = [];
    if (higher) parts.push("at least 3 bpm higher in " + count(higher));
    if (lower) parts.push("at least 3 bpm lower in " + count(lower));
    if (near) parts.push("within 2 bpm in " + count(near));
    const last = parts.pop()!;
    const split = parts.length ? parts.join(", ") + " and " + last : last;
    heartSpread = {
      body: `In ${heart.length} pairs of ${name} matched by duration, average ${metric} differed by at most 5%. Compared with other days, average HR after similar mornings was ${split}.`,
      sources: [
        {
          metric: "recorded",
          days: heart.map((r) => localDay(new Date(r.pair.a.date))).sort(),
        },
        {
          metric: "reference",
          days: heart.map((r) => localDay(new Date(r.pair.b.date))).sort(),
        },
      ],
    };
  }
  return {
    body,
    distribution,
    heartSpread,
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
