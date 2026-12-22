import { join } from "node:path";
import { cases } from "../../../private/__tests__/fixtures/verification";
import { builds, type Block, type Row } from "./blocks";
import { dataset, phrases, serialize, splits, type Split } from "./generate";
import type { Group } from "./phrases";
import { random, seedOf } from "./random";
import {
  cohorts,
  followUpFacts,
  recalledFacts,
  recoveryFacts,
  render,
  styles,
  type Rating,
  type Scores,
  type Tally,
} from "./scenarios";

const ratings = ["energy", "rested", "motivation", "soreness"] as const;
const names = {
  energy: "energy",
  rested: "feeling rested",
  motivation: "motivation",
  soreness: "soreness",
  hrv: "HRV",
};
const groupNames = {
  "All matched days": "all matched days",
  "Low load": "low-load days",
  "Typical load": "days with a typical training load",
  "High load": "high-load days",
  "1 workout": "days with one recorded workout",
  "2+ workouts": "days with two or more recorded workouts",
  "No workouts found": "days without recorded workouts",
};

function contrast(
  group: Group,
  a: string,
  b: string,
  x: string,
  y: string,
): Block {
  if (a === b || x === y) throw Error("Indistinguishable contrast");
  return [
    { group, evidence: a, claim: x, supported: true },
    { group, evidence: a, claim: y, supported: false },
    { group, evidence: b, claim: x, supported: false },
    { group, evidence: b, claim: y, supported: true },
  ];
}

function ratingClaims(metric: Rating, from: number, to: number) {
  const name = names[metric];
  const a = from + "/5",
    b = to + "/5";
  return {
    train: [
      `You rated ${name} ${a} on the recalled morning and ${b} the following morning.`,
      `Your score for ${name} changed from ${a} to ${b} overnight.`,
      `For ${name}, you logged ${a} first and ${b} the next day.`,
      `By the next morning your rating for ${name} was ${b}, compared with ${a} the day before.`,
      `On those two mornings you rated ${name} ${a} and ${b}, respectively.`,
      `Your rating for ${name} ${to > from ? "rose" : "fell"} from ${a} to ${b} by the next morning.`,
    ],
    validation: [`The first check-in put ${name} at ${a}, the next at ${b}.`],
    test: [`A day after you gave ${name} ${a}, you gave it ${b}.`],
  };
}

function countClaims(
  metric: string,
  direction: string,
  cohort: string,
  days: number,
  k: number,
  n: number,
) {
  const noun =
    metric === "your rested rating" ? "ratings for feeling rested" : metric;
  const when = days === 1 ? "the next morning" : "day " + days;
  return {
    train: [
      `For ${cohort}, ${metric} was ${direction} on ${when} in ${k} of ${n} pairs.`,
      `In ${k} out of ${n} comparisons for ${cohort}, ${metric} was ${direction} on ${when}.`,
      `On ${when}, ${k} of the ${n} pairs for ${cohort} showed ${direction} ${noun}.`,
      `Of ${n} paired observations for ${cohort}, ${k} showed ${direction} ${noun} on ${when}.`,
      `Using ${cohort} as a baseline, ${metric} was ${direction} on ${when} in ${k} of ${n} cases.`,
      `Looking at ${cohort}, the count with ${direction} ${noun} on ${when} was ${k} out of ${n}.`,
      `Across ${n} pairs for ${cohort}, ${metric} was ${direction} in ${k} on ${when}.`,
      `On ${when}, ${metric} was ${direction} for ${k} out of ${n} pairs in ${cohort}.`,
      `For ${cohort}, ${k} of ${n} comparisons showed ${direction} ${noun} on ${when}.`,
      `Of the ${n} pairs for ${cohort}, ${k} had ${direction} ${noun} on ${when}.`,
    ],
    challenge: [
      `Among ${n} comparisons for ${cohort}, ${k} showed ${direction} ${noun} on ${when}.`,
      `On ${when}, the number of pairs with ${direction} ${noun} for ${cohort} was ${k} out of ${n}.`,
    ],
    validation: [
      `Taking ${cohort} as the reference, ${k} in ${n} pairs showed ${direction} ${noun} on ${when}.`,
    ],
    test: [
      `For ${cohort} there were ${n} comparisons, with ${metric} ${direction} in ${k} on ${when}.`,
    ],
  };
}

export function expanded(version: "v2" | "v3" | "v4" = "v2") {
  const original = dataset();
  const challenge: Row[] = [];
  const reserved = new Set(
    cases.flatMap((c) => [...c.today, ...c.history].map(([x]) => x)),
  );
  const uses = new Map<string, number>();
  const seen = new Set<string>();
  for (const split of splits) {
    for (const r of original[split]) {
      seen.add(r.evidence);
      if (split !== "train") reserved.add(r.claim);
      uses.set(r.claim, (uses.get(r.claim) ?? 0) + 1);
    }
  }
  const output = {} as Record<Split, Row[]>;
  for (const split of ["test", "validation", "train"] as const) {
    let rng = random(seedOf("v2/" + split));
    const p = phrases[split];
    const blocks: Block[] = [];
    function add(label: string, make: () => Block | null) {
      for (let attempt = 0; attempt < 1500; attempt++) {
        const block = make();
        if (
          !block ||
          block.some(
            (r) =>
              seen.has(r.evidence) ||
              reserved.has(r.claim) ||
              (uses.get(r.claim) ?? 0) > 4 ||
              r.evidence.length >= 1700,
          )
        )
          continue;
        for (const r of block) {
          seen.add(r.evidence);
          uses.set(r.claim, (uses.get(r.claim) ?? 0) + 1);
        }
        blocks.push(block);
        return;
      }
      throw Error("Cannot fill " + split + " " + label);
    }

    const score = () => rng.int(1, 5);
    const scores = (): Scores => ({
      energy: score(),
      rested: score(),
      soreness: score(),
      motivation: score(),
    });
    for (const metric of ratings)
      for (let a = 1; a < 5; a++)
        for (let b = a + 1; b <= 5; b++)
          for (const [i, x] of ratingClaims(metric, a, b)[split].entries())
            add(metric, () => {
              const first = scores(),
                next = scores();
              const style = rng.pick(styles);
              const base = {
                note: rng.pick(p.neutral),
                sessions: [],
                pulse: null,
                sleep: rng.int(300, 540),
                hrv: rng.int(30, 95),
              };
              const show = (from: number, to: number) =>
                render(
                  recalledFacts({
                    ...base,
                    scores: { ...first, [metric]: from },
                    next: { ...next, [metric]: to },
                  }),
                  style,
                );
              return contrast(
                "direction",
                show(a, b),
                show(b, a),
                x,
                ratingClaims(metric, b, a)[split][i]!,
              );
            });

    // Vary one feature of the statement while holding the others fixed.
    const addCounts = (mode: "base" | "v3" | "v4" | "challenge") => {
      const focused = mode === "v3" || mode === "v4";
      const groups =
        mode === "v3"
          ? (["direction"] as const)
          : (["direction", "window", "denominator", "population"] as const);
      const repeats = {
        base: split === "train" ? 10 : 1,
        v3: 20,
        v4: 5,
        challenge: 1,
      }[mode];
      for (const metric of [...ratings, "hrv"] as const)
        for (const days of [1, 3, 7] as const)
          for (const change of ["up", "down", "same"] as const)
            for (const group of groups)
              for (let i = 0; i < repeats; i++)
                add(group, () => {
                  const n =
                      mode === "challenge" ? rng.int(17, 19) : rng.int(5, 16),
                    k = rng.int(1, n - 2);
                  const cohort = rng.pick(cohorts);
                  const style = rng.pick(styles);
                  const index =
                    mode === "challenge"
                      ? rng.int(0, 1)
                      : focused
                        ? rng.int(6, 9)
                        : split === "train"
                          ? rng.int(0, 5)
                          : 0;
                  const other = rng.pick(
                    (["up", "down", "same"] as const).filter(
                      (c) => c !== change,
                    ),
                  );
                  const tally = (total: number, move: keyof Tally): Tally => {
                    const rest = total - k;
                    const t = { up: 0, down: 0, same: 0 };
                    t[move] = k;
                    const [l, r] = (["up", "down", "same"] as const).filter(
                      (c) => c !== move,
                    );
                    t[l!] = rng.int(0, rest);
                    t[r!] = rest - t[l!];
                    return t;
                  };
                  const a = tally(n, change);
                  if (group === "direction" && a[other] === k) return null;
                  // Half the new blocks differ by just one paired observation.
                  if (
                    focused &&
                    group === "direction" &&
                    i % 2 === 0 &&
                    Math.abs(a[other] - k) !== 1
                  )
                    return null;
                  const b =
                    group === "direction"
                      ? { ...a, [other]: k, [change]: a[other] }
                      : group === "denominator"
                        ? tally(n + rng.pick([-1, 1]), change)
                        : a;
                  function observation(
                    t: Tally,
                    horizon: 1 | 3 | 7,
                    c: typeof cohort,
                    move: keyof Tally,
                  ) {
                    const total = t.up + t.down + t.same;
                    const facts =
                      horizon === 1
                        ? recoveryFacts({
                            cohort: c,
                            inRange: total,
                            estimated: false,
                            seed: 1,
                            hrv: metric === "hrv" ? t : null,
                            ratings: metric === "hrv" ? {} : { [metric]: t },
                          })
                        : followUpFacts([
                            {
                              horizon,
                              cohort: c,
                              possible: total,
                              estimated: false,
                              metrics: { [metric]: t },
                            },
                          ]);
                    const name =
                      metric === "rested"
                        ? "your rested rating"
                        : names[metric];
                    const word = {
                      up: "higher",
                      down: "lower",
                      same: "unchanged",
                    }[move];
                    return {
                      evidence: render(facts, style),
                      claim: countClaims(
                        name,
                        word,
                        groupNames[c],
                        horizon,
                        k,
                        total,
                      )[mode === "challenge" ? "challenge" : split][index]!,
                    };
                  }
                  const x = observation(a, days, cohort, change);
                  const y = observation(
                    b,
                    group === "window"
                      ? rng.pick(([1, 3, 7] as const).filter((d) => d !== days))
                      : days,
                    group === "population"
                      ? rng.pick(cohorts.filter((c) => c !== cohort))
                      : cohort,
                    group === "direction" ? other : change,
                  );
                  return contrast(
                    group,
                    x.evidence,
                    y.evidence,
                    x.claim,
                    y.claim,
                  );
                });
    };
    addCounts("base");

    if (split === "train") {
      const extra = {
        value: 250,
        unit: 100,
        denominator: 110,
        population: 100,
        direction: 100,
        window: 100,
        missing: 160,
        metric: 250,
        feedback: 140,
        sessions: 140,
        checkin: 120,
        partial: 292,
        overlap: 200,
      } as const;
      for (const [group, count] of Object.entries(extra))
        for (let i = 0; i < count; i++)
          add(group, () => rng.pick(builds[group as Group])({ rng, p }));
    }
    for (const r of blocks.flat()) reserved.add(r.claim);
    const old = original[split];
    if (split === "train") {
      for (let i = 0; i < old.length; i += 4)
        blocks.push(old.slice(i, i + 4) as Block);
      output[split] = rng.shuffle(blocks).flat();
      if (version !== "v2") {
        // Preserve the v2 prefix. The trainer shuffles all pairs each epoch.
        blocks.length = 0;
        addCounts(version);
        output[split].push(...blocks.flat());
        if (version === "v4") {
          // Unseen phrasing and larger cohorts, generated after all prior splits.
          blocks.length = 0;
          rng = random(seedOf("v4/challenge"));
          addCounts("challenge");
          challenge.push(...blocks.flat());
        }
      }
    } else {
      // The trainer reports the legacy and new evaluation slices separately.
      output[split] = [...old, ...rng.shuffle(blocks).flat()];
    }
  }
  return { ...output, challenge };
}

if (import.meta.main) {
  const version = Bun.argv.includes("--v4")
    ? "v4"
    : Bun.argv.includes("--v3")
      ? "v3"
      : "v2";
  const rows = expanded(version);
  const files = version === "v4" ? [...splits, "challenge" as const] : splits;
  for (const split of files) {
    await Bun.write(
      join(import.meta.dir, version, split + ".jsonl"),
      serialize(rows[split]),
    );
    console.log(split, rows[split].length);
  }
}
