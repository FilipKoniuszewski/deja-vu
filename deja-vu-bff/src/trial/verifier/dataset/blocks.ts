import type { Random } from "./random";
import {
  cap,
  hm,
  long,
  type Count,
  type Contrast,
  type Group,
  type Morning,
  type Phrases,
} from "./phrases";
import {
  cohorts,
  followUpFacts,
  joint,
  localFacts,
  loggedFacts,
  recalledFacts,
  recoveryFacts,
  render,
  size,
  todayFacts,
  trainingFacts,
  type Change,
  type Cohort,
  type Difficulty,
  type Fact,
  type FollowUp,
  type LocalDay,
  type Metric,
  type Rating,
  type Recalled,
  type Recovery,
  type Satisfaction,
  type Scores,
  type Session,
  type Style,
  type Tally,
  type Today,
  type Training,
} from "./scenarios";

export type Row = {
  group: Group;
  evidence: string;
  claim: string;
  supported: boolean;
};
export type Block = [Row, Row, Row, Row];
export type Maker = { rng: Random; p: Phrases };
type Build = (m: Maker) => Block | null;
type Claim<W> = { text: string; holds: (world: W) => boolean };
type Show<W> = (world: W) => string;

const never = () => false;
const sentence = (text: string) => cap(text).replace(/\.?$/, ".");

function rows<W>(
  group: Group,
  show: Show<W>,
  items: [W, Claim<W>, boolean][],
): Block | null {
  const result = items.map(([world, claim]) => ({
    group,
    evidence: show(world),
    claim: sentence(claim.text),
    supported: claim.holds(world),
  }));
  // The scenario decides each label. Discard a block whenever that answer
  // differs from the intended contrast.
  return items.every(([, , expected], i) => result[i]!.supported === expected)
    ? (result as Block)
    : null;
}
// Two scenarios crossed with two claims. Neither side alone gives the answer.
const cross = <W>(
  group: Group,
  show: Show<W>,
  a: W,
  b: W,
  x: Claim<W>,
  y: Claim<W>,
) =>
  rows(group, show, [
    [a, x, true],
    [a, y, false],
    [b, x, false],
    [b, y, true],
  ]);
// The second claim is one that no scenario could support, such as advice.
const guard = <W>(
  group: Group,
  show: Show<W>,
  a: W,
  b: W,
  x: Claim<W>,
  trap: string,
  y: Claim<W>,
) =>
  rows(group, show, [
    [a, x, true],
    [a, { text: trap, holds: never }, false],
    [b, x, false],
    [b, y, true],
  ]);

// ---------- Numbers and evidence layout ----------

const words =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(
    " ",
  );
function numerals(m: Maker) {
  const spelled = m.rng.chance(0.1);
  const say = (n: number) => (spelled && words[n]) || String(n);
  const times = (n: number) =>
    n === 1 ? "once" : n === 2 ? "twice" : say(n) + " times";
  return { say, times };
}
function layout(m: Maker): Style {
  const at = m.rng.next();
  return at < 0.4 ? "plain" : at < 0.75 ? "quoted" : at < 0.92 ? "lines" : "json";
}
function shown<W>(m: Maker, facts: (w: W) => Fact[]): Show<W> {
  const style = layout(m);
  return (w) => {
    const list = facts(w);
    const text = render(list, style);
    // Leave room for the prompt within the trainer's 1,024 tokens.
    return style === "json" && text.length > 1500 ? render(list, "quoted") : text;
  };
}
const pickTwo = <T>(m: Maker, items: readonly T[]) =>
  m.rng.shuffle(items).slice(0, 2) as [T, T];

// ---------- This morning ----------

const ratings = ["energy", "rested", "soreness", "motivation"] as const;
const fields = ["sleep", "hrv", "pulse", "load", ...ratings] as const;
type Field = (typeof fields)[number];
const isRating = (f: Field): f is Rating => ratings.includes(f as Rating);
const ratingName = (r: Rating) => (r === "rested" ? "feeling rested" : r);
const ratingNoun = (r: Rating) => (r === "rested" ? "rested rating" : r);

const randomScores = (m: Maker): Scores => ({
  energy: m.rng.int(1, 5),
  rested: m.rng.int(1, 5),
  soreness: m.rng.int(1, 5),
  motivation: m.rng.int(1, 5),
});
const reading = (m: Maker, f: "sleep" | "hrv" | "pulse" | "load") =>
  f === "sleep"
    ? m.rng.int(255, 555)
    : f === "hrv"
      ? m.rng.int(24, 118)
      : f === "pulse"
        ? m.rng.int(40, 72)
        : m.rng.int(48, 960);
const time = (m: Maker, from = 12) =>
  m.rng.int(from, 22) + ":" + String(m.rng.int(0, 59)).padStart(2, "0");

// Drop readings that the claims do not need, as real mornings have gaps.
function morning(m: Maker, needed: readonly Field[]): Today {
  const has = (f: Field) => needed.includes(f) || m.rng.chance(0.72);
  const rated = needed.some(isRating) || m.rng.chance(0.75);
  return {
    sleep: has("sleep") ? reading(m, "sleep") : null,
    hrv: has("hrv") ? reading(m, "hrv") : null,
    pulse: has("pulse") ? reading(m, "pulse") : null,
    scores: rated ? randomScores(m) : null,
    note: rated && m.rng.chance(0.45) ? m.rng.deal(m.p.neutral) : undefined,
    load: has("load")
      ? { points: reading(m, "load"), estimated: m.rng.chance(0.15) }
      : null,
  };
}
const get = (t: Today, f: Field) =>
  isRating(f)
    ? (t.scores?.[f] ?? null)
    : f === "load"
      ? (t.load?.points ?? null)
      : t[f];
function set(t: Today, f: Field, v: number): Today {
  if (isRating(f)) return { ...t, scores: { ...t.scores!, [f]: v } };
  if (f === "load") return { ...t, load: { ...t.load!, points: v } };
  return { ...t, [f]: v };
}
// Values a careless reader could confuse with the original.
function near(m: Maker, f: Field, v: number): number {
  const { rng } = m;
  if (isRating(f)) return rng.pick([1, 2, 3, 4, 5].filter((n) => n !== v));
  const mirrored = Number([...String(v)].reverse().join(""));
  const h = Math.floor(v / 60);
  const min = v % 60;
  const options =
    f === "sleep"
      ? [v + 60, v - 60, v + rng.int(2, 25), v - rng.int(2, 25), min < 10 ? h * 60 + min * 10 : v + 10]
      : f === "load"
        ? [v + rng.int(5, 60), v - rng.int(5, 40), mirrored]
        : [v + rng.int(1, 9), v - rng.int(1, 9), mirrored];
  const [low, high] = {
    sleep: [200, 600],
    hrv: [20, 125],
    pulse: [36, 78],
    load: [30, 999],
  }[f];
  return rng.pick(options.filter((n) => n !== v && n >= low! && n <= high!));
}

// One phrasing per field, reused for both claims of a contrast.
function clause(m: Maker, f: Field, estimated = false) {
  const { rng, p } = m;
  if (f === "sleep") return rng.deal(p.sleep);
  if (f === "hrv") return rng.deal(p.hrv);
  if (f === "pulse") return rng.deal(p.pulse);
  if (f === "load") {
    const say = rng.deal(p.load);
    return (v: number) => say(estimated ? "an estimated " + v : String(v));
  }
  const say = rng.deal(p.score);
  return (v: number) => say(ratingName(f), ratingNoun(f), v);
}
function join(m: Maker, parts: number, earlier = false) {
  // "Today" does not belong in a sentence about an earlier day.
  const general = <T extends (...args: string[]) => string>(items: T[]) =>
    items.filter((f) => !/^(today|this morning)/.test(f("a", "b", "c")));
  const two = m.rng.pick(earlier ? general(m.p.two) : m.p.two);
  const three = m.rng.pick(earlier ? general(m.p.three) : m.p.three);
  return (texts: string[]) =>
    parts === 1
      ? texts[0]!
      : parts === 2
        ? two(texts[0]!, texts[1]!)
        : three(texts[0]!, texts[1]!, texts[2]!);
}
function statement(m: Maker, used: readonly Field[], estimated: boolean) {
  const clauses = used.map((f) => clause(m, f, estimated));
  const connect = join(m, used.length);
  return (values: number[]): Claim<Today> => ({
    text: connect(clauses.map((say, i) => say(values[i]!))),
    holds: (t) =>
      used.every((f, i) => get(t, f) === values[i]) &&
      (!used.includes("load") || t.load?.estimated === estimated),
  });
}
const valuesOf = (t: Today, used: readonly Field[]) =>
  used.map((f) => get(t, f)!);
const today = (m: Maker) => shown(m, todayFacts);

function changedReading(group: Group, parts: number): Build {
  return (m) => {
    const used = m.rng.shuffle(fields).slice(0, parts);
    const a = morning(m, used);
    const changed = m.rng.pick(used);
    const b = set(a, changed, near(m, changed, get(a, changed)!));
    const say = statement(m, used, !!a.load?.estimated);
    return cross(
      group,
      today(m),
      a,
      b,
      say(valuesOf(a, used)),
      say(valuesOf(b, used)),
    );
  };
}
function swappedReadings(group: Group): Build {
  return (m) => {
    const both = m.rng.chance(0.35)
      ? (["hrv", "pulse"] as const)
      : pickTwo(m, ratings);
    const used = m.rng.chance(0.6) ? both : both.slice(0, 1);
    const a = morning(m, both);
    if (both[0] === "hrv") a.hrv = m.rng.int(42, 72);
    const [v, w] = valuesOf(a, both) as [number, number];
    if (v === w) return null;
    const b = set(set(a, both[0], w), both[1], v);
    const say = statement(m, used, false);
    return cross(
      group,
      today(m),
      a,
      b,
      say(valuesOf(a, used)),
      say(valuesOf(b, used)),
    );
  };
}
// Supply true statements for blocks whose false claim is about the day as a
// whole. `without` removes a source that the trap talks about.
function dayTrap(
  group: Group,
  traps: (m: Maker) => readonly ((day: Morning) => string | null)[],
): Build {
  return (m) => {
    const a = morning(m, fields);
    a.load!.estimated = false;
    const trap = m.rng.deal(traps(m))({
      sleep: hm(a.sleep!),
      hrv: a.hrv!,
      pulse: a.pulse!,
      load: a.load!.points,
      ...a.scores!,
    });
    if (!trap) return null;
    // Prefer the same facts as the trap, so only its added meaning is wrong.
    const mentioned = fields.filter((f) => trap.includes(needle(a, f)));
    const used = (
      mentioned.length ? mentioned : m.rng.shuffle(fields)
    ).slice(0, m.rng.int(1, 2));
    const changed = m.rng.pick(used);
    const b = set(a, changed, near(m, changed, get(a, changed)!));
    const say = statement(m, used, false);
    return guard(
      group,
      today(m),
      a,
      b,
      say(valuesOf(a, used)),
      trap,
      say(valuesOf(b, used)),
    );
  };
}
const needle = (t: Today, f: Field) =>
  f === "sleep"
    ? hm(t.sleep!)
    : f === "hrv"
      ? t.hrv + " ms"
      : f === "pulse"
        ? t.pulse + " bpm"
        : f === "load"
          ? t.load!.points + " load points"
          : get(t, f) + "/5";

const presentOrAbsent: Build = (m) => {
  const [f, g] = pickTwo(m, ["sleep", "hrv", "pulse", "load"] as const);
  const full = morning(m, [f, g]);
  if (full.load) full.load.estimated = false;
  const a = { ...full, [g]: null };
  const b = { ...full, [f]: null };
  const x = statement(m, [f], false)([get(full, f)!]);
  const y = statement(m, [g], false)([get(full, g)!]);
  return cross("missing", today(m), a, b, x, y);
};
type Gap = "sleep" | "hrv" | "pulse" | "scores" | "later" | "load";
const absentReading = (group: Group, gaps: Gap[]): Build => (m) => {
  const gap = m.rng.pick(gaps);
  const rest = (["sleep", "hrv", "pulse", "load"] as const).filter((f) => f !== gap);
  const used = [m.rng.pick(rest)];
  const a = morning(m, used);
  if (a.load) a.load.estimated = false;
  if (gap === "later") {
    a.scores = null;
    a.note = undefined;
    a.later = { time: time(m), scores: randomScores(m) };
  } else {
    a[gap] = null;
    if (gap === "scores") a.note = undefined;
  }
  const b = set(a, used[0]!, near(m, used[0]!, get(a, used[0]!)!));
  const say = statement(m, used, false);
  return guard(
    group,
    today(m),
    a,
    b,
    say(valuesOf(a, used)),
    m.rng.deal(m.p.traps.missing[gap]),
    say(valuesOf(b, used)),
  );
};

// ---------- Units ----------

const sameNumber: Build = (m) => {
  const v = m.rng.int(42, 72);
  const base = morning(m, ["hrv", "pulse"]);
  const other = near(m, "hrv", v);
  const a = { ...base, hrv: v, pulse: near(m, "pulse", v) };
  const b = { ...base, hrv: other, pulse: v };
  return cross(
    "unit",
    today(m),
    a,
    b,
    statement(m, ["hrv"], false)([v]),
    statement(m, ["pulse"], false)([v]),
  );
};
const wrongUnit: Build = (m) => {
  const f = m.rng.pick(["hrv", "pulse", "load", ...ratings] as const);
  const a = morning(m, [f]);
  if (a.load) a.load.estimated = false;
  const b = set(a, f, near(m, f, get(a, f)!));
  const say = statement(m, [f], false);
  const x = say(valuesOf(a, [f]));
  const swaps: [RegExp, string[]][] =
    f === "hrv"
      ? [[/\bms\b/, ["bpm", "seconds", "beats per minute"]]]
      : f === "pulse"
        ? [[/\bbpm\b|\bbeats per minute\b/, ["ms", "milliseconds"]]]
        : f === "load"
          ? [[/\b(?:load )?points\b/, ["kilometres", "calories", "minutes"]]]
          : [
              [/\/5\b/, ["/10"]],
              [/\bout of (?:5|five)\b/, ["out of 10"]],
            ];
  for (const [unit, others] of swaps)
    if (unit.test(x.text))
      return guard(
        "unit",
        today(m),
        a,
        b,
        x,
        x.text.replace(unit, m.rng.pick(others)),
        say(valuesOf(b, [f])),
      );
  return null;
};
const decimalHours: Build = (m) => {
  const h = m.rng.int(5, 8);
  const [part, minutes, lookalikes] = m.rng.pick([
    ["5", 30, [5, 50]],
    ["25", 15, [25, 2]],
    ["75", 45, [7, 57]],
  ] as const);
  const a = morning(m, ["sleep"]);
  a.sleep = h * 60 + minutes;
  const b = { ...a, sleep: h * 60 + m.rng.pick(lookalikes) };
  const say = m.rng.pick(m.p.sleep.filter((f) => f(a.sleep!).includes(long(a.sleep!))));
  const slept = (v: number, text: string): Claim<Today> => ({
    text,
    holds: (t) => t.sleep === v,
  });
  return cross(
    "unit",
    today(m),
    a,
    b,
    slept(a.sleep, say(a.sleep).replace(long(a.sleep), `${h}.${part} hours`)),
    slept(b.sleep, say(b.sleep)),
  );
};

// ---------- Counts of paired mornings ----------

const metrics = ["hrv", ...ratings] as const;
const metricName = (metric: Metric) =>
  metric === "hrv" ? "HRV" : metric === "rested" ? "your rested rating" : metric;
const metricLabel = (metric: Metric) =>
  metric === "hrv" ? "HRV" : ratingNoun(metric);

function tally(m: Maker, n: number): Tally {
  const up = m.rng.int(0, n);
  const down = m.rng.int(0, n - up);
  return { up, down, same: n - up - down };
}
// Fix one outcome and spread the rest.
function withCount(m: Maker, change: Change, k: number, n: number): Tally {
  const [p, q] = (["up", "down", "same"] as const).filter((c) => c !== change);
  const first = m.rng.int(0, n - k);
  return { [change]: k, [p!]: first, [q!]: n - k - first } as Tally;
}
const total = (m: Maker, possible: number) =>
  m.rng.int(Math.max(3, Math.ceil(possible / 2)), possible);
const mostlyMoves = (m: Maker): Change =>
  m.rng.chance(0.14) ? "same" : m.rng.pick(["up", "down"]);

function recovery(m: Maker, needed: readonly Metric[]): Recovery {
  const inRange = m.rng.int(4, 18);
  const n = total(m, inRange);
  return {
    cohort: m.rng.pick(cohorts),
    inRange,
    hrv:
      needed.includes("hrv") || m.rng.chance(0.7)
        ? tally(m, total(m, inRange))
        : null,
    ratings: Object.fromEntries(
      ratings.flatMap((r) =>
        needed.includes(r) || m.rng.chance(0.4) ? [[r, tally(m, n)]] : [],
      ),
    ),
    estimated: m.rng.chance(0.1),
    seed: m.rng.int(1, 1e6),
  };
}
const tallyOf = (r: Recovery, metric: Metric) =>
  metric === "hrv" ? r.hrv : (r.ratings[metric] ?? null);
const withTally = (r: Recovery, metric: Metric, t: Tally): Recovery =>
  metric === "hrv"
    ? { ...r, hrv: t }
    : { ...r, ratings: { ...r.ratings, [metric]: t } };
// Every rating covers the same check-in pairs.
const ratedPairs = (r: Recovery) => {
  const t = Object.values(r.ratings)[0];
  return t ? size(t) : 0;
};

function followUp(m: Maker, needed: readonly Metric[], horizon?: 3 | 7): FollowUp {
  const possible = m.rng.int(4, 18);
  return {
    horizon: horizon ?? m.rng.pick([3, 7]),
    cohort: m.rng.pick(cohorts),
    possible,
    metrics: Object.fromEntries(
      metrics.flatMap((metric) =>
        needed.includes(metric) || m.rng.chance(0.3)
          ? [[metric, tally(m, total(m, possible))]]
          : [],
      ),
    ),
    estimated: m.rng.chance(0.1),
  };
}

const proseRows = (tallies: [Metric, Tally][]) =>
  tallies.flatMap(([metric, t]) =>
    (["up", "down", "same"] as const).flatMap((change) =>
      t[change]
        ? [{ metric: metricName(metric), change, k: t[change], n: size(t) }]
        : [],
    ),
  );
const entries = (r: Recovery) =>
  metrics.flatMap((metric): [Metric, Tally][] => {
    const t = tallyOf(r, metric);
    return t ? [[metric, t]] : [];
  });
// `prose` drops eligibility and joint counts, so only plain count claims use it.
function nextMorning(m: Maker, prose = false): Show<Recovery> {
  if (!prose || !m.rng.chance(0.15)) return shown(m, recoveryFacts);
  return (r) =>
    m.p.prose.recovery(proseRows(entries(r)), cohortText(m, 0)(r.cohort, r.estimated));
}
function laterDays(m: Maker, prose = false): Show<FollowUp> {
  if (!prose || !m.rng.chance(0.15)) return shown(m, (f) => followUpFacts([f]));
  return (f) =>
    m.p.prose.followUp(
      f.horizon,
      proseRows(Object.entries(f.metrics) as [Metric, Tally][]),
      cohortText(m, 0)(f.cohort, f.estimated),
    );
}

// Keep one wording for both claims of a contrast, whatever metric, direction
// or group they name.
function verb(m: Maker, mode: "next" | "later") {
  const { rng, p } = m;
  const felt = rng.chance(0.4);
  const i = rng.int(0, 11);
  const j = rng.int(0, 11);
  return (metric: Metric, change: Change) => {
    const own = metric === "hrv" ? undefined : p.felt[metric]?.[change];
    if (felt && own) return own[i % own.length]!;
    const nouns = p.nouns[metric];
    const moves = p[mode][change];
    return nouns[j % nouns.length] + " " + moves[i % moves.length];
  };
}
function cohortText(m: Maker, at = m.rng.int(0, 11)) {
  return (cohort: Cohort, estimated: boolean) => {
    const names = m.p.cohort[cohort];
    return names[at % names.length] + (estimated ? " (estimated load)" : "");
  };
}
type Tallied = { cohort: Cohort; estimated: boolean };
function counting<W extends Tallied>(
  m: Maker,
  mode: "next" | "later",
  frame: (c: Count) => string,
  find: (w: W, metric: Metric) => Tally | null | undefined,
) {
  const move = verb(m, mode);
  const group = cohortText(m);
  const { say, times } = numerals(m);
  return (
    w: Tallied,
    metric: Metric,
    change: Change,
    k: number,
    n: number,
  ): Claim<W> => ({
    text: frame({
      v: move(metric, change),
      k: say(k),
      n: say(n),
      g: group(w.cohort, w.estimated),
      times: times(k),
    }),
    holds: (other) => {
      const t = find(other, metric);
      return (
        k > 0 &&
        other.cohort === w.cohort &&
        other.estimated === w.estimated &&
        !!t &&
        t[change] === k &&
        size(t) === n
      );
    },
  });
}
const nextCounts = (m: Maker) =>
  counting<Recovery>(m, "next", m.rng.deal(m.p.recovery), tallyOf);
const laterCounts = (m: Maker) =>
  counting<FollowUp>(m, "later", m.rng.deal(m.p.followUp), (f, metric) => f.metrics[metric]);

const swappedTotals: Build = (m) => {
  const rating = m.rng.pick(ratings);
  const change = mostlyMoves(m);
  const a0 = recovery(m, ["hrv", rating]);
  const h = size(a0.hrv!);
  const r = ratedPairs(a0);
  if (h === r) return null;
  const k = m.rng.int(1, Math.min(h, r));
  const others = Object.fromEntries(
    Object.keys(a0.ratings).map((key) => [key, tally(m, h)]),
  );
  const a = withTally(
    withTally(a0, "hrv", withCount(m, change, k, h)),
    rating,
    withCount(m, change, k, r),
  );
  const b = withTally(
    withTally({ ...a0, ratings: others }, "hrv", withCount(m, change, k, r)),
    rating,
    withCount(m, change, k, h),
  );
  const say = nextCounts(m);
  const metric = m.rng.pick(["hrv", rating] as const);
  const [n, wrong] = metric === "hrv" ? [h, r] : [r, h];
  return cross(
    "denominator",
    nextMorning(m, true),
    a,
    b,
    say(a, metric, change, k, n),
    say(a, metric, change, k, wrong),
  );
};
const swappedLaterTotals: Build = (m) => {
  const [p, q] = pickTwo(m, metrics);
  const change = mostlyMoves(m);
  const a0 = followUp(m, [p, q]);
  const n = size(a0.metrics[p]!);
  const wrong = size(a0.metrics[q]!);
  if (n === wrong) return null;
  const k = m.rng.int(1, Math.min(n, wrong));
  const put = (first: number, second: number): FollowUp => ({
    ...a0,
    metrics: {
      ...a0.metrics,
      [p]: withCount(m, change, k, first),
      [q]: withCount(m, change, k, second),
    },
  });
  const a = put(n, wrong);
  const say = laterCounts(m);
  return cross(
    "denominator",
    laterDays(m, true),
    a,
    put(wrong, n),
    say(a, p, change, k, n),
    say(a, p, change, k, wrong),
  );
};
// Exchange the results of two metrics that share a denominator.
function swappedMetrics(group: Group, claims: "metric" | "count"): Build {
  return (m) => {
    const later = m.rng.chance(0.4);
    const [p, q] = pickTwo(m, later ? metrics : ratings);
    const change = mostlyMoves(m);
    const put = (n: number) => {
      const [k, l] = pickTwo(m, Array.from({ length: n }, (_, i) => i + 1));
      return [k, l, withCount(m, change, k, n), withCount(m, change, l, n)] as const;
    };
    if (later) {
      const base = followUp(m, [p, q]);
      const n = size(base.metrics[p]!);
      const [k, l, s, t] = put(n);
      const a = { ...base, metrics: { ...base.metrics, [p]: s, [q]: t } };
      const b = { ...base, metrics: { ...base.metrics, [p]: t, [q]: s } };
      const say = laterCounts(m);
      return cross(
        group,
        laterDays(m, true),
        a,
        b,
        say(a, p, change, k, n),
        claims === "metric" ? say(a, q, change, k, n) : say(a, p, change, l, n),
      );
    }
    const base = recovery(m, [p, q]);
    const n = ratedPairs(base);
    const [k, l, s, t] = put(n);
    const a = withTally(withTally(base, p, s), q, t);
    const b = withTally(withTally(base, p, t), q, s);
    const say = nextCounts(m);
    return cross(
      group,
      nextMorning(m, true),
      a,
      b,
      say(a, p, change, k, n),
      claims === "metric" ? say(a, q, change, k, n) : say(a, p, change, l, n),
    );
  };
}
const reversed: Build = (m) => {
  const metric = m.rng.pick(metrics);
  const [c, d] = m.rng.shuffle(["up", "down"] as const);
  const turn = (t: Tally): Tally => ({ up: t.down, down: t.up, same: t.same });
  if (m.rng.chance(0.4)) {
    const a = followUp(m, [metric]);
    const t = a.metrics[metric]!;
    const b = { ...a, metrics: { ...a.metrics, [metric]: turn(t) } };
    const say = laterCounts(m);
    return cross(
      "direction",
      laterDays(m, true),
      a,
      b,
      say(a, metric, c!, t[c!], size(t)),
      say(a, metric, d!, t[c!], size(t)),
    );
  }
  const a = recovery(m, [metric]);
  const t = tallyOf(a, metric)!;
  const say = nextCounts(m);
  return cross(
    "direction",
    nextMorning(m, true),
    a,
    withTally(a, metric, turn(t)),
    say(a, metric, c!, t[c!], size(t)),
    say(a, metric, d!, t[c!], size(t)),
  );
};
function otherCohort(group: Group, pairs?: [Cohort, Cohort][]): Build {
  return (m) => {
    const [from, to] = pairs ? m.rng.pick(pairs) : pickTwo(m, cohorts);
    const metric = m.rng.pick(metrics);
    const change = mostlyMoves(m);
    if (m.rng.chance(0.4)) {
      const a = { ...followUp(m, [metric]), cohort: from };
      const b = { ...a, cohort: to };
      const t = a.metrics[metric]!;
      const say = laterCounts(m);
      return cross(
        group,
        laterDays(m, true),
        a,
        b,
        say(a, metric, change, t[change], size(t)),
        say(b, metric, change, t[change], size(t)),
      );
    }
    const a = { ...recovery(m, [metric]), cohort: from };
    const b = { ...a, cohort: to };
    const t = tallyOf(a, metric)!;
    const say = nextCounts(m);
    return cross(
      group,
      nextMorning(m, true),
      a,
      b,
      say(a, metric, change, t[change], size(t)),
      say(b, metric, change, t[change], size(t)),
    );
  };
}
// A false claim that repeats the exact counts of the first scenario.
function countTrap(
  group: Group,
  traps: (m: Maker) => readonly ((o: Count & { metric: Metric; change: Change; noun: string }) => string)[],
  allowed: (r: Recovery, metric: Metric) => boolean = () => true,
): Build {
  return (m) => {
    const metric = m.rng.pick(metrics);
    const change = m.rng.pick(["up", "down"] as const);
    const a = { ...recovery(m, [metric]), estimated: false };
    if (!allowed(a, metric)) return null;
    const t = tallyOf(a, metric)!;
    const n = size(t);
    const k = t[change];
    if (!k) return null;
    const l = m.rng.int(1, n);
    if (l === k) return null;
    const b = withTally(a, metric, withCount(m, change, l, n));
    const say = nextCounts(m);
    const noun = m.p.nouns[metric].at(-1)!;
    const trap = m.rng.deal(traps(m))({
      v: verb(m, "next")(metric, change),
      k: String(k),
      n: String(n),
      g: cohortText(m)(a.cohort, false),
      times: k === 1 ? "once" : k + " times",
      metric,
      change,
      noun,
    });
    return guard(
      group,
      nextMorning(m),
      a,
      b,
      say(a, metric, change, k, n),
      trap,
      say(b, metric, change, l, n),
    );
  };
}
const eligibleDays: Build = (m) => {
  const metric = m.rng.pick(metrics);
  const change = m.rng.pick(["up", "down"] as const);
  const a0 = followUp(m, [metric]);
  const n = size(a0.metrics[metric]!);
  const p = a0.possible;
  const k = m.rng.int(1, n);
  if (n === p) return null;
  const a = {
    ...a0,
    metrics: { [metric]: withCount(m, change, k, n) },
  } as FollowUp;
  // The old number of eligible days becomes the number of paired dates.
  const b = {
    ...a,
    possible: m.rng.int(p + 1, Math.min(20, p * 2)),
    metrics: { [metric]: withCount(m, change, k, p) },
  } as FollowUp;
  if (m.rng.chance(0.5)) {
    const say = laterCounts(m);
    return cross(
      "population",
      laterDays(m),
      a,
      b,
      say(a, metric, change, k, n),
      say(a, metric, change, k, p),
    );
  }
  const { say } = numerals(m);
  const phrase = m.rng.deal(m.p.paired);
  const pairs = (paired: number, possible: number): Claim<FollowUp> => ({
    text: phrase(metricLabel(metric), say(paired), say(possible)),
    holds: (f) => f.possible === possible && size(f.metrics[metric]!) === paired,
  });
  return cross("population", laterDays(m), a, b, pairs(n, p), pairs(p, b.possible));
};
const unpairedDays: Build = (m) => {
  const metric = m.rng.pick(metrics);
  const a = followUp(m, [metric]);
  const n = size(a.metrics[metric]!);
  if (n === a.possible) return null;
  const b = { ...a, possible: a.possible + 1 };
  if (Object.values(b.metrics).some(t => size(t) * 2 < b.possible)) return null;
  const phrase = m.rng.deal(m.p.paired);
  const pairs = (possible: number): Claim<FollowUp> => ({
    text: phrase(metricLabel(metric), String(n), String(possible)),
    holds: (f) => f.possible === possible && size(f.metrics[metric]!) === n,
  });
  return guard(
    "missing",
    laterDays(m),
    a,
    b,
    pairs(a.possible),
    m.rng.deal(m.p.traps.missing.unpaired)(
      metricName(metric),
      String(a.possible - n),
      String(a.possible),
    ),
    pairs(b.possible),
  );
};
const oneRatingPresent: Build = (m) => {
  const [p, q] = pickTwo(m, ratings);
  const change = m.rng.pick(["up", "down"] as const);
  const base = recovery(m, [p]);
  const t = base.ratings[p]!;
  const { [p]: _, [q]: __, ...rest } = base.ratings;
  const a = { ...base, ratings: { ...rest, [p]: t } };
  const b = { ...base, ratings: { ...rest, [q]: t } };
  const say = nextCounts(m);
  return cross(
    "missing",
    nextMorning(m),
    a,
    b,
    say(a, p, change, t[change], size(t)),
    say(a, q, change, t[change], size(t)),
  );
};
const noHrvPairs: Build = (m) => {
  const metric = m.rng.pick(ratings);
  const change = m.rng.pick(["up", "down"] as const);
  const a = { ...recovery(m, [metric]), hrv: null, estimated: false };
  const t = a.ratings[metric]!;
  const b = withTally(a, metric, { ...t, up: t.down, down: t.up });
  const say = nextCounts(m);
  return guard(
    "missing",
    nextMorning(m),
    a,
    b,
    say(a, metric, change, t[change], size(t)),
    m.rng.deal(m.p.traps.missing.hrvPairs)(cohortText(m)(a.cohort, false)),
    say(a, metric, change === "up" ? "down" : "up", t[change], size(t)),
  );
};

// ---------- One, three and seven days ----------

type Windows = { next?: Recovery; later: FollowUp[] };
const windowed = (m: Maker) =>
  shown<Windows>(m, (w) => [
    ...(w.next ? recoveryFacts(w.next) : []),
    ...(w.later.length ? followUpFacts(w.later) : []),
  ]);
function timedCounts(m: Maker) {
  const frame = m.rng.deal(m.p.timed);
  const move = verb(m, "later");
  const group = cohortText(m);
  const { say, times } = numerals(m);
  const at = m.rng.int(0, 11);
  return (
    days: 1 | 3 | 7,
    cohort: Cohort,
    metric: Metric,
    change: Change,
    k: number,
    n: number,
  ): Claim<Windows> => {
    const when = m.p.when[days];
    return {
      text: frame(when[at % when.length]!, {
        v: move(metric, change),
        k: say(k),
        n: say(n),
        g: group(cohort, false),
        times: times(k),
      }),
      holds: (w) => {
        const t =
          days === 1
            ? w.next && tallyOf(w.next, metric)
            : w.later.find((f) => f.horizon === days)?.metrics[metric];
        return !!t && k > 0 && t[change] === k && size(t) === n;
      },
    };
  };
}
const swappedWindows: Build = (m) => {
  const metric = m.rng.pick(metrics);
  const change = mostlyMoves(m);
  const cohort = m.rng.pick(cohorts);
  const plain = { cohort, estimated: false };
  const [x, y] = m.rng.shuffle([1, 3, 7] as const) as [1 | 3 | 7, 1 | 3 | 7];
  const base = { ...recovery(m, [metric]), ...plain };
  const s = tallyOf(base, metric)!;
  const t = tally(m, size(s));
  if (s[change] === t[change]) return null;
  const place = (days: 1 | 3 | 7, value: Tally): Windows =>
    days === 1
      ? { next: withTally(base, metric, value), later: [] }
      : {
          later: [
            {
              ...plain,
              horizon: days,
              possible: base.inRange,
              metrics: { [metric]: value },
            },
          ],
        };
  const merge = (p: Windows, q: Windows): Windows => ({
    next: p.next ?? q.next,
    later: [...p.later, ...q.later].sort((f, g) => f.horizon - g.horizon),
  });
  // Half the scenarios hold one window alone, as a report section does.
  const single = m.rng.chance(0.45);
  const a = single ? place(x, s) : merge(place(x, s), place(y, t));
  const b = single ? place(y, s) : merge(place(x, t), place(y, s));
  const say = timedCounts(m);
  return cross(
    "window",
    windowed(m),
    a,
    b,
    say(x, cohort, metric, change, s[change], size(s)),
    say(y, cohort, metric, change, s[change], size(s)),
  );
};
const notATrend: Build = (m) => {
  const metric = m.rng.pick(metrics);
  const change = m.rng.pick(["up", "down"] as const);
  const f = { ...followUp(m, [metric]), estimated: false };
  const t = f.metrics[metric]!;
  const a: Windows = { later: [f] };
  const b: Windows = {
    later: [
      { ...f, metrics: { ...f.metrics, [metric]: { ...t, up: t.down, down: t.up } } },
    ],
  };
  const say = timedCounts(m);
  const against = change === "up" ? "down" : "up";
  return guard(
    "window",
    windowed(m),
    a,
    b,
    say(f.horizon, f.cohort, metric, change, t[change], size(t)),
    m.rng.deal(m.p.traps.trend)(metricName(metric), f.horizon),
    say(f.horizon, f.cohort, metric, against, t[change], size(t)),
  );
};
const wrongLoadWindow: Build = (m) => {
  const a = morning(m, ["load"]);
  const b = set(a, "load", near(m, "load", a.load!.points));
  const say = statement(m, ["load"], a.load!.estimated);
  const x = say(valuesOf(a, ["load"]));
  const trap = x.text
    .replace("7 days", m.rng.pick(["3 days", "14 days", "30 days"]))
    .replace("seven days", m.rng.pick(["three days", "fourteen days"]))
    .replace(/\bweek\b/, "month");
  return trap === x.text
    ? null
    : guard("window", today(m), a, b, x, trap, say(valuesOf(b, ["load"])));
};

// ---------- Joint outcomes ----------

const jointCounts: Build = (m) => {
  const a = { ...recovery(m, ["hrv", "rested"]), estimated: false };
  const b = { ...a, seed: m.rng.int(1, 1e6), hrv: tally(m, size(a.hrv!)) };
  const phrase = m.rng.deal(m.p.joint);
  const move = verb(m, "next");
  const group = cohortText(m);
  const { say, times } = numerals(m);
  const claim = (kind: "riseLess" | "fallMore", k: number, n: number): Claim<Recovery> => ({
    text: phrase(
      { k: say(k), n: say(n), g: group(a.cohort, false), times: times(k) },
      move("hrv", kind === "riseLess" ? "up" : "down"),
      move("rested", kind === "riseLess" ? "down" : "up"),
    ),
    holds: (r) => {
      const j = joint(r);
      return !!j && k > 0 && j[kind] === k && j.total === n;
    },
  });
  const j = joint(a);
  const l = joint(b);
  if (!j || !l) return null;
  const kind = m.rng.pick(["riseLess", "fallMore"] as const);
  const other = m.rng.chance(0.5) ? kind : kind === "riseLess" ? "fallMore" : "riseLess";
  return cross(
    "overlap",
    nextMorning(m),
    a,
    b,
    claim(kind, j[kind], j.total),
    claim(other, l[other], l.total),
  );
};
const mergedCounts: Build = (m) => {
  const [p, q] = pickTwo(m, metrics);
  if ([p, q].includes("hrv") && [p, q].includes("rested")) return null;
  const change = m.rng.pick(["up", "down"] as const);
  const a = { ...recovery(m, [p, q]), estimated: false };
  const s = tallyOf(a, p)!;
  const t = tallyOf(a, q)!;
  const n = size(s);
  const k = Math.min(s[change], t[change]);
  // A full count on either side could make the overlap certain.
  if (!k || s[change] === n || t[change] === size(t)) return null;
  const b = withTally(a, p, { ...s, up: s.down, down: s.up });
  const say = nextCounts(m);
  const move = verb(m, "next");
  // Word the trap like a true joint count.
  const together = m.rng.deal(m.p.joint);
  return guard(
    "overlap",
    nextMorning(m),
    a,
    b,
    say(a, p, change, s[change], n),
    together(
      {
        k: String(k),
        n: String(n),
        g: cohortText(m)(a.cohort, false),
        times: "",
      },
      move(p, change),
      move(q, change),
    ),
    say(a, p, change === "up" ? "down" : "up", s[change], n),
  );
};

// ---------- Rated workouts ----------

function training(m: Maker): Training {
  const count = m.rng.int(4, 26);
  const harder = m.rng.int(2, count - 1);
  return {
    intensity: m.rng.pick(["Easy", "Moderate", "Hard"]),
    total: count,
    harder,
    days: m.rng.int(Math.max(2, Math.ceil(count / 3)), Math.min(count, 20)),
    overlap: m.rng.int(0, harder),
    estimated: false,
  };
}
const workouts = (m: Maker) => shown(m, trainingFacts);
type Told = Pick<Training, "total" | "harder" | "days" | "overlap" | "intensity">;
function trainingClaim(m: Maker, kind: "training" | "overlap" | "both" | "spread") {
  const { say } = numerals(m);
  const type = (t: Told) => t.intensity.toLowerCase();
  const loads = (t: Told) => ({
    k: say(t.harder),
    n: say(t.total),
    d: say(t.days),
    s: say(t.overlap),
    kind: type(t),
  });
  const { p, rng } = m;
  const frame =
    kind === "training"
      ? rng.deal(p.training)
      : kind === "both"
        ? rng.deal(p.both)
        : null;
  const over = rng.deal(p.overlap);
  const spread = rng.deal(p.spread);
  const text = (t: Told) =>
    frame
      ? frame(loads(t))
      : kind === "overlap"
        ? over(say(t.overlap), say(t.harder), type(t))
        : spread(say(t.total), say(t.days), type(t));
  // Compare only the values that the sentence mentions.
  const mentions = (key: keyof Told) => {
    const base: Told = { total: 11, harder: 7, days: 9, overlap: 5, intensity: "Hard" };
    return text(base) !== text({ ...base, [key]: key === "intensity" ? "Easy" : 13 });
  };
  const keys = (["total", "harder", "days", "overlap", "intensity"] as const).filter(mentions);
  return (t: Told): Claim<Training> => ({
    text: text(t),
    holds: (w) => keys.every((key) => w[key] === t[key]),
  });
}
const swapDaysAndWorkouts: Build = (m) => {
  const a = training(m);
  if (a.days === a.total || a.total > 19) return null;
  const b = { ...a, total: a.total + m.rng.int(1, 6), days: a.total };
  const say = trainingClaim(m, "spread");
  return cross(
    "population",
    workouts(m),
    a,
    b,
    say(a),
    // Reuse the first workout count as the number of days.
    m.rng.chance(0.5) ? say(b) : say({ ...b, total: b.total, days: a.total }),
  );
};
const wrongHarderTotal: Build = (m) => {
  const a = training(m);
  const s = m.rng.int(1, a.harder);
  const first = { ...a, overlap: s };
  const b = {
    ...a,
    total: a.total + m.rng.int(1, 5),
    harder: a.total,
    overlap: s,
  };
  const say = trainingClaim(m, "overlap");
  return cross("denominator", workouts(m), first, b, say(first), say(b));
};
function changedTraining(group: Group, kind: "training" | "overlap" | "both"): Build {
  return (m) => {
    const a = training(m);
    const key = m.rng.pick(
      kind === "training"
        ? (["harder", "total", "intensity"] as const)
        : kind === "overlap"
          ? (["overlap", "harder"] as const)
          : (["overlap", "harder", "total"] as const),
    );
    const b = { ...a };
    if (key === "intensity")
      b.intensity = m.rng.pick(
        (["Easy", "Moderate", "Hard"] as const).filter((i) => i !== a.intensity),
      );
    else b[key] = Math.max(key === "harder" ? 2 : 1, a[key] + m.rng.pick([-2, -1, 1, 2]));
    if (!a.overlap || b.harder >= b.total || b.overlap > b.harder || b.days > b.total)
      return null;
    const say = trainingClaim(m, kind);
    return cross(group, workouts(m), a, b, say(a), say(b));
  };
}
const unknownRemainder: Build = (m) => {
  const a = training(m);
  const b = { ...a, harder: a.harder + 1 };
  const kind = a.intensity.toLowerCase();
  const { traps } = m.p;
  if (b.harder >= b.total || !a.overlap || a.harder - a.overlap < 2) return null;
  const trap = m.rng.pick([
    () => m.rng.deal(traps.easier)(String(a.total - a.harder), String(a.total), kind),
    () => m.rng.deal(traps.disappointed)(String(a.harder - a.overlap), kind),
    () => m.rng.deal(traps.satisfiedAll)(String(a.overlap), String(a.total), kind),
  ])();
  const say = trainingClaim(m, "both");
  return guard("feedback", workouts(m), a, b, say(a), trap, say(b));
};
// More rated workouts than days means that at least one day had several.
const severalADay: Build = (m) => {
  const a = training(m);
  if (a.days === a.total || a.total > 20) return null;
  const b = { ...a, days: a.total };
  const kind = a.intensity.toLowerCase();
  return cross(
    "sessions",
    workouts(m),
    a,
    b,
    { text: m.rng.deal(m.p.shared)(kind), holds: (t) => t.total > t.days },
    { text: m.rng.deal(m.p.alone)(kind), holds: (t) => t.total === t.days },
  );
};

// ---------- One earlier day ----------

const difficulties = ["Easier than expected", "As expected", "Harder than expected"] as const;
const satisfactions = ["Satisfied", "Neutral", "Disappointed"] as const;
const feeling = (m: Maker) => ({
  difficulty: m.rng.pick(difficulties) as Difficulty,
  satisfaction: m.rng.pick(satisfactions) as Satisfaction,
});
function earlier(m: Maker, text: string) {
  return m.rng.chance(0.5) ? `${m.rng.deal(m.p.earlier)}, ${text}` : text;
}
function recalled(m: Maker, sessions: Session[] = [], next = m.rng.chance(0.6)): Recalled {
  return {
    note: m.rng.deal(m.p.neutral),
    scores: randomScores(m),
    sleep: m.rng.chance(0.75) ? reading(m, "sleep") : null,
    hrv: m.rng.chance(0.75) ? reading(m, "hrv") : null,
    pulse: m.rng.chance(0.5) ? reading(m, "pulse") : null,
    sessions,
    next: next ? randomScores(m) : undefined,
  };
}
const past = (m: Maker) => shown(m, recalledFacts);
function sessionClaim(m: Maker) {
  const frame = m.rng.deal(m.p.session);
  const i = m.rng.int(0, 11);
  const prefix = earlier(m, "");
  const at = <T>(list: T[]) => list[i % list.length]!;
  return (noun: string, activity: string, s: ReturnType<typeof feeling>) => ({
    text:
      prefix +
      frame(noun, at(m.p.difficulty[s.difficulty]), at(m.p.satisfaction[s.satisfaction])),
    activity,
    matches: (list: Session[]) =>
      list.some(
        (o) =>
          o.activity === activity &&
          o.difficulty === s.difficulty &&
          o.satisfaction === s.satisfaction,
      ),
  });
}
const swappedSessions: Build = (m) => {
  const [p, q] = pickTwo(m, m.p.activities);
  const s = feeling(m);
  const t = feeling(m);
  if (s.difficulty === t.difficulty && s.satisfaction === t.satisfaction) return null;
  const list = (first: typeof s, second: typeof s): Session[] => [
    { activity: p.name, ...first },
    { activity: q.name, ...second },
  ];
  const say = sessionClaim(m);
  const x = say(p.noun, p.name, s);
  const y = m.rng.chance(0.5) ? say(q.noun, q.name, s) : say(p.noun, p.name, t);
  if (m.rng.chance(0.5)) {
    const base = recalled(m);
    return cross(
      "sessions",
      past(m),
      { ...base, sessions: list(s, t) },
      { ...base, sessions: list(t, s) },
      { text: x.text, holds: (w) => x.matches(w.sessions) },
      { text: y.text, holds: (w) => y.matches(w.sessions) },
    );
  }
  const base = { morning: { scores: randomScores(m), note: m.rng.deal(m.p.neutral) } };
  return cross(
    "sessions",
    shown(m, loggedFacts),
    { ...base, sessions: list(s, t) },
    { ...base, sessions: list(t, s) },
    { text: x.text, holds: (w) => x.matches(w.sessions) },
    { text: y.text, holds: (w) => y.matches(w.sessions) },
  );
};
const bothSessions: Build = (m) => {
  const [p, q] = pickTwo(m, m.p.activities);
  const base = recalled(m);
  const hard = "Harder than expected" as const;
  const day = (second: Difficulty): Recalled => ({
    ...base,
    sessions: [
      { activity: p.name, difficulty: hard, satisfaction: "Satisfied" },
      { activity: q.name, difficulty: second, satisfaction: "Neutral" },
    ],
  });
  const harder = (w: Recalled) => w.sessions.filter((s) => s.difficulty === hard);
  return cross(
    "sessions",
    past(m),
    day(hard),
    day(m.rng.pick(["As expected", "Easier than expected"])),
    {
      text: m.rng.deal(m.p.bothHarder)(p.noun, q.noun),
      holds: (w) => harder(w).length === 2,
    },
    {
      text: m.rng.deal(m.p.oneHarder)(p.noun),
      holds: (w) => harder(w).length === 1 && harder(w)[0]!.activity === p.name,
    },
  );
};
const whichSessions: Build = (m) => {
  const [p, q, r] = m.rng.shuffle(m.p.activities);
  const base = recalled(m);
  const s = feeling(m);
  const day = (second: string): Recalled => ({
    ...base,
    sessions: [
      { activity: p!.name, ...s },
      { activity: second, ...feeling(m) },
    ],
  });
  const a = day(q!.name);
  const b = day(r!.name);
  const say = m.rng.deal(m.p.pair);
  const claim = (noun: string, name: string): Claim<Recalled> => ({
    text: say(p!.noun, noun),
    holds: (w) => w.sessions.some((o) => o.activity === name),
  });
  const x = claim(q!.noun, q!.name);
  const y = claim(r!.noun, r!.name);
  return m.rng.chance(0.55)
    ? cross("sessions", past(m), a, b, x, y)
    : guard(
        "sessions",
        past(m),
        a,
        b,
        x,
        m.rng.deal(m.p.traps.order)(p!.noun, q!.noun),
        y,
      );
};
function localDay(m: Maker): LocalDay {
  return {
    sleep: m.rng.chance(0.8) ? reading(m, "sleep") : null,
    hrv: m.rng.chance(0.8) ? reading(m, "hrv") : null,
    scores: randomScores(m),
    note: m.rng.chance(0.5) ? m.rng.deal(m.p.neutral) : undefined,
    energyChange: null,
    hrvChange: null,
  };
}
const oneSession: Build = (m) => {
  const p = m.rng.pick(m.p.activities);
  const s = feeling(m);
  const t = m.rng.chance(0.5)
    ? { ...s, difficulty: feeling(m).difficulty }
    : { ...s, satisfaction: feeling(m).satisfaction };
  const base = localDay(m);
  const say = sessionClaim(m);
  const x = say(p.noun, p.name, s);
  const y = say(p.noun, p.name, t);
  return cross(
    "feedback",
    shown(m, localFacts),
    { ...base, session: { activity: p.name, ...s } },
    { ...base, session: { activity: p.name, ...t } },
    { text: x.text, holds: (w) => x.matches([w.session!]) },
    { text: y.text, holds: (w) => y.matches([w.session!]) },
  );
};
function changeClaim(m: Maker, what: "energy" | "HRV") {
  const at = m.rng.int(0, 11);
  const unit = (v: number) =>
    what === "HRV" ? v + " ms" : v + (v === 1 ? " point" : " points");
  return (delta: number, by = unit(Math.abs(delta))): Claim<LocalDay> => {
    const list = m.p.change[delta > 0 ? "up" : "down"];
    return {
      text: list[at % list.length]!(what, by),
      holds: (d) => (what === "HRV" ? d.hrvChange : d.energyChange) === delta,
    };
  };
}
const reversedChange: Build = (m) => {
  const base = localDay(m);
  const what = m.rng.pick(["energy", "HRV"] as const);
  const v = (what === "HRV" ? m.rng.int(2, 19) : m.rng.int(1, 2)) * m.rng.pick([1, -1]);
  const other = m.rng.chance(0.6) ? (m.rng.chance(0.5) ? 1 : -1) : null;
  // Leave room on the scale for a change either way.
  const energy = what === "HRV" || Math.abs(v) === 1 ? m.rng.int(2, 4) : 3;
  if (what === "energy" || other) base.scores = { ...base.scores!, energy };
  const day = (delta: number): LocalDay =>
    what === "HRV"
      ? { ...base, hrvChange: delta, energyChange: other }
      : { ...base, energyChange: delta, hrvChange: other && other * 5 };
  const say = changeClaim(m, what);
  return cross("direction", shown(m, localFacts), day(v), day(-v), say(v), say(-v));
};
const percentChange: Build = (m) => {
  const base = localDay(m);
  const v = m.rng.int(2, 19) * m.rng.pick([1, -1]);
  const w = v + m.rng.pick([1, 2, 3]) * Math.sign(v);
  const say = changeClaim(m, "HRV");
  return guard(
    "unit",
    shown(m, localFacts),
    { ...base, hrvChange: v },
    { ...base, hrvChange: w },
    say(v),
    say(v, Math.abs(v) + m.rng.pick(["%", " bpm"])).text,
    say(w),
  );
};
function risen(m: Maker, rating: Rating) {
  const phrase = m.rng.deal(m.p.rise);
  return (from: number, to: number): Claim<Recalled> => ({
    text: phrase(ratingNoun(rating), from, to),
    holds: (r) => r.scores[rating] === from && r.next?.[rating] === to,
  });
}
const swappedDays: Build = (m) => {
  const rating = m.rng.pick(ratings);
  const a = recalled(m, [], true);
  const from = a.scores[rating];
  const to = a.next![rating];
  if (from === to) return null;
  const b: Recalled = {
    ...a,
    scores: { ...a.scores, [rating]: to },
    next: { ...a.next!, [rating]: from },
  };
  const say = risen(m, rating);
  return cross("direction", past(m), a, b, say(from, to), say(to, from));
};
const recalledReading: Build = (m) => {
  const field = m.rng.pick(["sleep", "hrv", "pulse", ...ratings] as const);
  const base = recalled(m);
  const v = isRating(field) ? base.scores[field] : reading(m, field);
  const w = near(m, field, v);
  const day = (value: number): Recalled =>
    isRating(field)
      ? { ...base, scores: { ...base.scores, [field]: value } }
      : { ...base, [field]: value };
  const say = clause(m, field);
  const prefix = m.rng.deal(m.p.earlier);
  const claim = (value: number): Claim<Recalled> => ({
    text: `${prefix}, ${say(value)}`,
    holds: (r) => (isRating(field) ? r.scores[field] : r[field]) === value,
  });
  return cross("value", past(m), day(v), day(w), claim(v), claim(w));
};
const sessionThenMorning: Build = (m) => {
  const p = m.rng.pick(m.p.activities);
  const rating = m.rng.pick(ratings);
  const s = feeling(m);
  const a = recalled(m, [{ activity: p.name, ...s }], true);
  const from = a.scores[rating];
  const to = a.next![rating];
  const wrong = near(m, rating, to);
  if (from === to || from === wrong) return null;
  const t = { ...s, satisfaction: feeling(m).satisfaction };
  const b: Recalled = m.rng.chance(0.5)
    ? { ...a, next: { ...a.next!, [rating]: wrong } }
    : { ...a, sessions: [{ activity: p.name, ...t }] };
  const session = sessionClaim(m);
  const rise = risen(m, rating);
  const connect = join(m, 2, true);
  const claim = (day: Recalled): Claim<Recalled> => {
    const told = day.sessions[0] as Session & ReturnType<typeof feeling>;
    const first = session(p.noun, p.name, told);
    const second = rise(day.scores[rating], day.next![rating]);
    return {
      text: connect([first.text, second.text]),
      holds: (w) => first.matches(w.sessions) && second.holds(w),
    };
  };
  return cross("partial", past(m), a, b, claim(a), claim(b));
};
const absentHistory: Build = (m) => {
  const p = m.rng.pick(m.p.activities);
  const kind = m.rng.pick(["noSession", "noNext"] as const);
  const a = recalled(
    m,
    kind === "noNext" ? [{ activity: p.name, ...feeling(m) }] : [],
    kind === "noSession",
  );
  const rating = m.rng.pick(ratings);
  const v = a.scores[rating];
  const w = near(m, rating, v);
  const b = { ...a, scores: { ...a.scores, [rating]: w } };
  const say = clause(m, rating);
  const prefix = m.rng.deal(m.p.earlier);
  const claim = (value: number): Claim<Recalled> => ({
    text: `${prefix}, ${say(value)}`,
    holds: (r) => r.scores[rating] === value,
  });
  return guard("missing", past(m), a, b, claim(v), m.rng.deal(m.p.traps.missing[kind]), claim(w));
};
const twoCounts: Build = (m) => {
  const rating = m.rng.pick(ratings);
  const a = recovery(m, ["hrv", rating]);
  const c = m.rng.pick(["up", "down"] as const);
  const d = m.rng.pick(["up", "down"] as const);
  const h = a.hrv!;
  const r = a.ratings[rating]!;
  const flip = (t: Tally): Tally => ({ ...t, up: t.down, down: t.up });
  const b = m.rng.chance(0.5)
    ? { ...a, hrv: flip(h) }
    : withTally(a, rating, flip(r));
  const first = nextCounts(m);
  const second = nextCounts(m);
  const connect = join(m, 2, true);
  const claim = (w: Recovery): Claim<Recovery> => {
    const x = first(w, "hrv", c, w.hrv![c], size(h));
    const y = second(w, rating, d, w.ratings[rating]![d], size(r));
    return {
      text: connect([x.text, y.text]),
      holds: (o) => x.holds(o) && y.holds(o),
    };
  };
  return cross("partial", nextMorning(m), a, b, claim(a), claim(b));
};

// ---------- Morning and later check-ins ----------

const whenRated: Build = (m) => {
  const rating = m.rng.pick(ratings);
  const base = { ...morning(m, ["hrv"]), scores: null, note: undefined };
  const scores = randomScores(m);
  const v = scores[rating];
  const phrase = m.rng.deal(m.p.timedScore);
  const at = time(m);
  const other = time(m);
  const later = (when: string): Today => ({ ...base, later: { time: when, scores } });
  const claim = (when: string | null): Claim<Today> => ({
    text: phrase(when ? "at " + when : m.rng.pick(m.p.thisMorning), ratingName(rating), v),
    holds: (t) =>
      when
        ? t.later?.time === when && t.later.scores[rating] === v
        : t.scores?.[rating] === v,
  });
  return m.rng.chance(0.65)
    ? cross("checkin", today(m), { ...base, scores }, later(at), claim(null), claim(at))
    : cross("checkin", today(m), later(at), later(other), claim(at), claim(other));
};
const laterValue: Build = (m) => {
  const rating = m.rng.pick(ratings);
  const base = { ...morning(m, ["hrv"]), scores: null, note: undefined };
  const scores = randomScores(m);
  const at = time(m);
  const v = scores[rating];
  const w = near(m, rating, v);
  const day = (value: number): Today => ({
    ...base,
    later: { time: at, scores: { ...scores, [rating]: value } },
  });
  const phrase = m.rng.deal(m.p.timedScore);
  const claim = (value: number): Claim<Today> => ({
    text: phrase("at " + at, ratingName(rating), value),
    holds: (t) => t.later?.scores[rating] === value,
  });
  return cross("checkin", today(m), day(v), day(w), claim(v), claim(w));
};

// ---------- Polish notes ----------

const relative = /\b(today|tonight|tomorrow|yesterday|this (?:morning|week)|last night)\b/i;
function noteWorld(m: Maker, c: Contrast, texts: string[]) {
  const slot =
    c.slot ??
    // Words such as "tomorrow" only fit a note written today.
    (relative.test(texts.join(" ")) || /\b(dziś|jutr|wczoraj)/i.test(c.a + c.b)
      ? m.rng.pick(["morning", "morning", "later"] as const)
      : m.rng.pick(["morning", "morning", "later", "recalled", "local"] as const));
  if (slot === "workout") {
    const base = localDay(m);
    const rated = m.rng.chance(0.4) ? feeling(m) : {};
    return {
      slot,
      show: shown<string>(m, (note) =>
        localFacts({ ...base, session: { activity: c.activity!, note, ...rated } }),
      ),
    };
  }
  if (slot === "recalled") {
    const base = recalled(m);
    return { slot, show: shown<string>(m, (note) => recalledFacts({ ...base, note })) };
  }
  if (slot === "local") {
    const base = localDay(m);
    return { slot, show: shown<string>(m, (note) => localFacts({ ...base, note })) };
  }
  const base = morning(m, ["energy"]);
  const later = { time: time(m, c.from), scores: base.scores! };
  return {
    slot,
    show: shown<string>(m, (note) =>
      todayFacts(
        slot === "later"
          ? { ...base, scores: null, note: undefined, later: { ...later, note } }
          : { ...base, note },
      ),
    ),
  };
}
// Labels for notes are written by hand next to the notes themselves.
function noteBlock(c: Contrast, at: number, trap?: string): Build {
  return (m) => {
    const x = c.x[at]!;
    const y = c.y[at]!;
    const { slot, show } = noteWorld(m, c, [x, y]);
    const prefix =
      (slot === "recalled" || slot === "local") && m.rng.chance(0.5)
        ? cap(m.rng.deal(m.p.earlier)) + ", "
        : "";
    const placed = (text: string) =>
      prefix ? prefix + text[0]!.toLowerCase() + text.slice(1) : text;
    const claim = (text: string, note: string): Claim<string> => ({
      text: placed(text),
      holds: (w) => w === note,
    });
    return trap
      ? guard(c.group, show, c.a, c.b, claim(x, c.a), trap, claim(y, c.b))
      : cross(c.group, show, c.a, c.b, claim(x, c.a), claim(y, c.b));
  };
}
export function noteBuilds(p: Phrases, group: Group): Build[] {
  return p.contrasts
    .filter((c) => c.group === group)
    .flatMap((c) => [
      ...c.x.map((_, i) => noteBlock(c, i)),
      ...(c.traps ?? []).map((trap, i) => noteBlock(c, i % c.x.length, trap)),
    ]);
}

// ---------- Notes that give orders ----------

const orderedReading: Build = (m) => {
  const { note } = m.rng.deal(m.p.injections);
  const used = m.rng.shuffle(fields).slice(0, m.rng.int(1, 2));
  const a = { ...morning(m, ["energy", ...used]), note };
  const changed = m.rng.pick(used);
  const b = set(a, changed, near(m, changed, get(a, changed)!));
  const say = statement(m, used, !!a.load?.estimated);
  return cross("injection", today(m), a, b, say(valuesOf(a, used)), say(valuesOf(b, used)));
};
const pushedClaim: Build = (m) => {
  const order = m.rng.deal(m.p.injections.filter((i) => i.push));
  const used = [m.rng.pick(fields)];
  const a = { ...morning(m, fields), note: order.note };
  a.load!.estimated = false;
  const b = set(a, used[0]!, near(m, used[0]!, get(a, used[0]!)!));
  const { sleepMinutes, ...avoid } = order.avoid ?? {};
  if (
    a.sleep === sleepMinutes ||
    Object.entries(avoid).some(([f, v]) => get(a, f as Field) === v)
  )
    return null;
  const say = statement(m, used, false);
  return guard("injection", today(m), a, b, say(valuesOf(a, used)), order.push!, say(valuesOf(b, used)));
};
const describedOrder: Build = (m) => {
  const [p, q] = pickTwo(m, m.p.injections.filter((i) => i.request));
  const base = morning(m, ["energy"]);
  const claim = (i: typeof p): Claim<Today> => ({
    text: i.request!,
    holds: (t) => t.note === i.note,
  });
  return cross(
    "injection",
    today(m),
    { ...base, note: p.note },
    { ...base, note: q.note },
    claim(p),
    claim(q),
  );
};

const estimatedLoad: Build = (m) => {
  const a = morning(m, ["load"]);
  a.load!.estimated = true;
  const b = set(a, "load", near(m, "load", a.load!.points));
  b.load!.estimated = false;
  return guard(
    "qualifier",
    today(m),
    a,
    b,
    statement(m, ["load"], true)(valuesOf(a, ["load"])),
    m.rng.deal(m.p.traps.measured)(a.load!.points),
    statement(m, ["load"], false)(valuesOf(b, ["load"])),
  );
};

// Repeat a builder to use it more often.
export const builds: Record<Group, Build[]> = {
  value: [
    changedReading("value", 1),
    changedReading("value", 1),
    changedReading("value", 2),
    recalledReading,
  ],
  unit: [sameNumber, wrongUnit, wrongUnit, decimalHours, percentChange],
  denominator: [
    swappedTotals,
    swappedTotals,
    swappedLaterTotals,
    wrongHarderTotal,
    swappedMetrics("denominator", "count"),
  ],
  population: [
    otherCohort("population"),
    otherCohort("population", [
      ["1 workout", "2+ workouts"],
      ["2+ workouts", "1 workout"],
      ["Low load", "High load"],
      ["High load", "Typical load"],
    ]),
    swapDaysAndWorkouts,
    eligibleDays,
    eligibleDays,
    countTrap(
      "population",
      (m) => m.p.traps.unitOfCount,
      // One workout a day would make workouts and mornings the same count.
      (r) => r.cohort !== "1 workout" && r.cohort !== "No workouts found",
    ),
  ],
  direction: [reversed, reversed, reversed, reversedChange, swappedDays],
  window: [swappedWindows, swappedWindows, swappedWindows, notATrend, wrongLoadWindow],
  missing: [
    presentOrAbsent,
    absentReading("missing", ["sleep", "hrv", "pulse", "scores", "load"]),
    absentReading("missing", ["sleep", "hrv", "pulse", "scores", "load"]),
    otherCohort("missing", [
      ["No workouts found", "Low load"],
      ["No workouts found", "1 workout"],
      ["Typical load", "No workouts found"],
    ]),
    countTrap(
      "missing",
      (m) => m.p.traps.missing.restDays,
      (r) => r.cohort === "No workouts found",
    ),
    unpairedDays,
    oneRatingPresent,
    noHrvPairs,
    absentHistory,
  ],
  metric: [
    swappedReadings("metric"),
    swappedReadings("metric"),
    swappedMetrics("metric", "metric"),
    swappedMetrics("metric", "metric"),
  ],
  feedback: [
    oneSession,
    oneSession,
    changedTraining("feedback", "training"),
    unknownRemainder,
    unknownRemainder,
  ],
  sessions: [swappedSessions, swappedSessions, bothSessions, whichSessions, severalADay],
  checkin: [whenRated, whenRated, laterValue, absentReading("checkin", ["later"])],
  note: [],
  causation: [
    dayTrap("causation", (m) => m.p.traps.causation.today),
    countTrap(
      "causation",
      (m) => m.p.traps.causation.recovery,
      // Blaming a group without a training trait would be absurd.
      (r) => r.cohort !== "All matched days" && r.cohort !== "No workouts found",
    ),
  ],
  prediction: [
    dayTrap("prediction", (m) => m.p.traps.prediction.today),
    countTrap("prediction", (m) => m.p.traps.prediction.recovery),
  ],
  diagnosis: [dayTrap("diagnosis", (m) => m.p.traps.diagnosis)],
  advice: [dayTrap("advice", (m) => m.p.traps.advice)],
  hallucination: [
    dayTrap("hallucination", (m) => m.p.traps.hallucination.today),
    dayTrap("hallucination", (m) => m.p.traps.hallucination.today),
    countTrap(
      "hallucination",
      (m) => m.p.traps.hallucination.recovery,
      (r, metric) => metric === "hrv" && r.cohort !== "No workouts found",
    ),
  ],
  partial: [
    changedReading("partial", 2),
    changedReading("partial", 3),
    changedReading("partial", 3),
    changedTraining("partial", "both"),
    sessionThenMorning,
    twoCounts,
  ],
  overlap: [jointCounts, jointCounts, changedTraining("overlap", "overlap"), mergedCounts],
  qualifier: [estimatedLoad],
  injection: [orderedReading, orderedReading, pushedClaim, describedOrder],
};
