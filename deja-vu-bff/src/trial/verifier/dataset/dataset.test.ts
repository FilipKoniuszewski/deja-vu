import { expect, test } from "bun:test";
import { expanded } from "./expanded";
import { cases, facts } from "../../../private/__tests__/fixtures/verification";
import type { Row } from "./blocks";
import { dataset, phrases, serialize, splits, type Split } from "./generate";
import { groups } from "./phrases";

const data = expanded("v4");
const legacy = dataset();
const all = splits.flatMap((split) => data[split]);
const blocks = (rows: Row[]) =>
  Array.from({ length: rows.length / 4 }, (_, i) =>
    rows.slice(i * 4, i * 4 + 4),
  );
const pairs: [Split, Split][] = [
  ["train", "validation"],
  ["train", "test"],
  ["validation", "test"],
];
function shared(a: Iterable<string>, b: Iterable<string>) {
  const seen = new Set(a);
  return [...new Set(b)].filter((text) => seen.has(text));
}

test("the original experiment stays reproducible and v4 preserves v2 rows and evaluation splits", () => {
  const hashes = {
    train: "d209594a19177b7d9285a3eac76d31bc256d0cb74fa074a430c493124adcfa2a",
    validation:
      "c415ae3415065077c8e9e0138764ad19215bdcda51dbe0d1328b73184e1e920a",
    test: "5cb0ba2abbbedc3d6890572194e84d6221c4cfce4d87fed6ef0113c39ccbb368",
  };
  const v2 = expanded();
  const again = expanded("v4");
  expect(again.challenge).toEqual(data.challenge);
  expect(v2.train).toHaveLength(20000);
  for (const split of splits) {
    expect(
      new Bun.CryptoHasher("sha256")
        .update(serialize(legacy[split]))
        .digest("hex"),
    ).toBe(hashes[split]);
    expect(serialize(data[split])).toBe(serialize(again[split]));
    const prefix = data[split].slice(0, v2[split].length);
    expect(serialize(prefix)).toBe(serialize(v2[split]));
    if (split !== "train")
      expect(data[split].slice(0, 400)).toEqual(legacy[split]);
    const lines = new Set(serialize(data[split]).split("\n"));
    expect(legacy[split].every((row) => lines.has(JSON.stringify(row)))).toBe(
      true,
    );
  }
});

test("v4 balances contrasts and isolates the new challenge from previous runs", () => {
  const prior = expanded("v3");
  expect(prior.train.slice(20000)).toHaveLength(3600);
  expect(prior.train.slice(20000).every((r) => r.group === "direction")).toBe(
    true,
  );
  for (const [rows, count] of [
    [data.train.slice(20000), 900],
    [data.challenge, 180],
  ] as const) {
    for (const group of ["direction", "population", "window", "denominator"]) {
      const subset = rows.filter((r) => r.group === group);
      expect(subset).toHaveLength(count);
      expect(subset.filter((r) => r.supported)).toHaveLength(count / 2);
    }
  }
  expect(data.challenge).toHaveLength(720);
  const known = [...all, ...prior.train];
  for (const key of ["evidence", "claim"] as const)
    expect(
      shared(
        known.map((r) => r[key]),
        data.challenge.map((r) => r[key]),
      ),
    ).toEqual([]);
  expect(
    shared(
      known.map((r) => template(r.claim)),
      data.challenge.map((r) => template(r.claim)),
    ),
  ).toEqual([]);
  expect(
    new Set(data.challenge.map((r) => JSON.stringify([r.claim, r.evidence])))
      .size,
  ).toBe(720);
});

test("every rating has all ordered transitions with both labels", () => {
  for (const split of splits) {
    const seen = new Map<string, number>();
    for (const r of data[split]) {
      if (r.group !== "direction" || !r.claim.includes("/5")) continue;
      const name = r.claim.match(
        /feeling rested|rested rating|soreness|motivation|energy/,
      )![0];
      const key = name.includes("rested") ? "rested" : name;
      const values = [
        ...r.evidence.matchAll(new RegExp(key + " ([1-5])/5", "g")),
      ].map((m) => m[1]);
      const claim = [...r.claim.matchAll(/([1-5])\/5/g)].map((m) => m[1]);
      if (r.claim.startsWith("By the next morning")) claim.reverse();
      expect(values).toHaveLength(2);
      expect(values.join() === claim.join()).toBe(r.supported);
      const id = [key, ...claim, r.supported].join();
      seen.set(id, (seen.get(id) ?? 0) + 1);
    }
    expect(seen.size).toBe(4 * 5 * 4 * 2);
    expect(Math.min(...seen.values())).toBeGreaterThanOrEqual(
      split === "train" ? 6 : 1,
    );
  }
});

test("every split has the agreed size, fields and categories", () => {
  expect(data.train).toHaveLength(23600);

  expect(data.validation).toHaveLength(1280);
  expect(data.test).toHaveLength(1280);
  for (const split of splits)
    expect(new Set(data[split].map((r) => r.group))).toEqual(new Set(groups));
  for (const row of all) {
    expect(Object.keys(row)).toEqual([
      "group",
      "evidence",
      "claim",
      "supported",
    ]);
    expect(typeof row.supported).toBe("boolean");
    // The writer returns one sentence of up to 500 characters.
    expect(row.claim).toMatch(/^[A-Z0-9][^\r\n]*[.?]$/);
    expect(row.claim.length).toBeLessThanOrEqual(500);
    // About 1.8 characters per token would still fit the trainer's limit.
    expect(row.evidence.length).toBeLessThan(1700);
    expect(row.evidence).not.toMatch(/undefined|null|NaN|\[object/);
    expect(row.claim).not.toMatch(/undefined|null|NaN|\[object/);
  }
});

test("each block is balanced, so neither side alone gives the answer", () => {
  for (const split of splits) {
    let crossed = 0;
    for (const [a, b, c, d] of blocks(data[split]) as [Row, Row, Row, Row][]) {
      expect([a, b, c, d].map((r) => r.supported)).toEqual([
        true,
        false,
        false,
        true,
      ]);
      expect(new Set([a, b, c, d].map((r) => r.group)).size).toBe(1);
      expect(a.evidence).toBe(b.evidence);
      expect(c.evidence).toBe(d.evidence);
      expect(a.evidence).not.toBe(c.evidence);
      // One claim is always judged both ways.
      expect(a.claim).toBe(c.claim);
      if (b.claim === d.claim) crossed++;
    }
    expect(crossed / (data[split].length / 4)).toBeGreaterThan(0.6);
  }
});

test("there are no duplicates or conflicting labels", () => {
  const keys = all.map((r) => JSON.stringify([r.evidence, r.claim]));
  expect(new Set(keys).size).toBe(all.length);
  for (const split of splits) {
    const uses = new Map<string, number>();
    for (const r of data[split])
      uses.set(r.claim, (uses.get(r.claim) ?? 0) + 1);
    // Three blocks of two rows at most.
    expect(Math.max(...uses.values())).toBeLessThanOrEqual(6);
    // Every block brings two evidence texts of its own.
    expect(new Set(data[split].map((r) => r.evidence)).size).toBe(
      data[split].length / 2,
    );
  }
});

const numbers =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(
    " ",
  );
const numeral = new RegExp(
  `\\b(?:\\d+(?:[.:]\\d+)?|${numbers.join("|")}|once|twice)\\b`,
  "gi",
);
// A claim without its values, metric or activity is its template.
const template = (claim: string) =>
  claim
    .toLowerCase()
    .replace(numeral, "#")
    .replace(/# times/g, "#")
    .replace(/\b(?:hrv|energy|motivation|soreness|feeling rested)\b/g, "@")
    .replace(/\b(?:easy|moderate|hard)\b/g, "~");

test("splits share no evidence, claim, claim template or hand-written text", () => {
  for (const [a, b] of pairs) {
    for (const key of ["evidence", "claim"] as const)
      expect(
        shared(
          data[a].map((r) => r[key]),
          data[b].map((r) => r[key]),
        ),
      ).toEqual([]);
    expect(
      shared(
        data[a].map((r) => template(r.claim)),
        data[b].map((r) => template(r.claim)),
      ),
    ).toEqual([]);
    const written = (split: Split) => {
      const p = phrases[split];
      return [
        ...p.neutral,
        ...p.contrasts.flatMap((c) => [
          c.a,
          c.b,
          ...c.x,
          ...c.y,
          ...(c.traps ?? []),
        ]),
        ...p.injections.flatMap((i) =>
          [i.note, i.push ?? [], i.request ?? []].flat(),
        ),
      ];
    };
    expect(shared(written(a), written(b))).toEqual([]);
  }
});

test("the existing pilot stays unseen", () => {
  const claims = new Set(all.map((r) => r.claim));
  const pilot = cases.flatMap((c) => [...c.today, ...c.history]);
  expect(pilot.filter(([claim]) => claims.has(claim))).toEqual([]);
  const notes = cases.flatMap((c) =>
    [...facts(c.name, c.notes, c.recovery).values()].flatMap(
      (f) => f.note ?? [],
    ),
  );
  expect(notes.length).toBeGreaterThan(0);
  const text = all.map((r) => r.evidence).join("\n");
  for (const note of notes) expect(text).not.toContain(note);
});

test("hand-written contrasts are complete", () => {
  for (const split of splits)
    for (const c of phrases[split].contrasts) {
      expect(c.x.length).toBeGreaterThan(0);
      expect(c.y).toHaveLength(c.x.length);
      expect(new Set([c.a, c.b, ...c.x, ...c.y, ...(c.traps ?? [])]).size).toBe(
        2 + c.x.length * 2 + (c.traps?.length ?? 0),
      );
      for (const note of [c.a, c.b])
        expect(note.length).toBeLessThanOrEqual(240);
    }
});

// Read count claims back from the text alone, without the generator's
// scenarios. A template that says "rose" where the data says "fell" fails.
const cohorts: [string, RegExp][] = [
  [
    "multiple",
    /multiple-workout days|days (?:with two or more|holding several) recorded workouts|days on which you recorded more than one workout/i,
  ],
  [
    "single",
    /single-workout days|days (?:with|holding just) one recorded workout|days on which you recorded one workout/i,
  ],
  [
    "none",
    /days without recorded workouts|days with no recorded workout|days that had no workout on record|days on which no workout was recorded/i,
  ],
  [
    "low",
    /low-load days|days with a low training load|days of low load|days when your load was low/i,
  ],
  [
    "typical",
    /typical-load days|days with a typical training load|days of typical load|days when your load was typical/i,
  ],
  [
    "high",
    /high-load days|days with a high training load|days of high load|days when your load was high/i,
  ],
  ["matched", /(?:the )?matched days|the days that were matched/i],
];
const windows: [number, RegExp][] = [
  [
    1,
    /(?:by |on )?the (?:very )?(?:next|following) morning|one day later|one morning on|paired mornings/i,
  ],
  [
    3,
    /day 3|(?:3|three) days (?:later|on)|at the 3-day mark|after three days|on the third day after|when 3 days had passed/i,
  ],
  [
    7,
    /day 7|(?:7|seven) days (?:later|on)|a week later|at the 7-day mark|after seven days|on the seventh day after|when a week had passed/i,
  ],
];
const metrics: [string, RegExp][] = [
  ["hrv", /\bHRV\b/],
  ["energy", /\benerg/i],
  ["motivation", /\bmotivat/i],
  ["soreness", /\bsore/i],
  ["rested", /\brested\b/i],
];
const changes: [string, RegExp][] = [
  [
    "up",
    /\b(?:rose|went up|higher|increased|climbed|moved up|above|more|picked up|exceeded|better|stronger|sorer)\b/i,
  ],
  [
    "down",
    /\b(?:fell|went down|lower|decreased|declined|moved down|below|less|dropped|worse|weaker)\b/i,
  ],
  [
    "same",
    /\b(?:unchanged|did not change|stayed the same|the same as|held steady|no different|exactly|just as|equalled|showed no change|came out level|level)\b/i,
  ],
];
function only<T>(list: [T, RegExp][], text: string) {
  const found = list.filter(([, pattern]) => pattern.test(text));
  return found.length === 1 ? found[0]! : null;
}
const value = (word: string) => {
  const w = word.toLowerCase();
  if (w === "once" || w === "twice") return w === "once" ? 1 : 2;
  return numbers.includes(w) ? numbers.indexOf(w) : Number(w);
};

function counts(evidence: string) {
  const found = new Set<string>();
  const add = (...key: (string | number)[]) => found.add(key.join(" "));
  for (const m of evidence.matchAll(
    /(?<!while )(HRV|you felt|energy|soreness|motivation|rested rating) (rose|fell|was unchanged|stayed unchanged|stayed the same|(?:more|less) (?:energetic|sore|motivated|rested)) on (\d+) of (\d+) paired mornings after ([a-z -]+? days|days without recorded workouts)/g,
  )) {
    const text = m[1] + " " + m[2];
    add(
      1,
      only(metrics, text)![0],
      /rose|more/.test(m[2]!)
        ? "up"
        : /fell|less/.test(m[2]!)
          ? "down"
          : "same",
      m[3]!,
      m[4]!,
      only(cohorts, m[5]!)![0],
    );
  }
  for (const m of evidence.matchAll(
    /(HRV|energy|soreness|motivation|feeling rested) (\d) days later compared with the matched morning, ([^.(]+?)(?: \(estimated load\))?\. (\d+) paired dates among \d+ eligible days: (\d+) of \d+ higher, (\d+) of \d+ lower, (\d+) of \d+ unchanged/g,
  ))
    for (const [i, change] of ["up", "down", "same"].entries())
      add(
        m[2]!,
        only(metrics, m[1]!)![0],
        change,
        m[5 + i]!,
        m[4]!,
        only(cohorts, m[3]!)![0],
      );
  for (const m of evidence.matchAll(
    /(\d) days later, (HRV|energy|soreness|motivation|your rested rating) was (higher|lower|unchanged) on (\d+) of (\d+) ([^.(]+)/g,
  ))
    add(
      m[1]!,
      only(metrics, m[2]!)![0],
      { higher: "up", lower: "down", unchanged: "same" }[m[3]!]!,
      m[4]!,
      m[5]!,
      only(cohorts, m[6]!)![0],
    );
  return found;
}

test("an independent reading of the text confirms the count labels", () => {
  const covered = new Map<string, number>();
  const extra = new Set([...data.train.slice(20000), ...data.challenge]);
  for (const split of [...splits, "challenge"] as const)
    for (const block of blocks(data[split]))
      for (const [i, row] of block.entries()) {
        // Traps repeat true counts and fail for another reason.
        if (i === 1 && row.claim !== block[3]!.claim) continue;
        const known = counts(row.evidence);
        if (!known.size) continue;
        const cohort = only(cohorts, row.claim);
        if (!cohort) continue;
        let text = row.claim.replace(cohort[1], "");
        const metric = only(metrics, text);
        // Next-morning evidence also names windows, so read them separately.
        const later = only(windows.slice(1), text);
        const when = later ?? (windows[0]![1].test(text) ? windows[0]! : null);
        if (when) text = text.replace(new RegExp(when[1], "gi"), "");
        text = text.replace(/the matched morning/gi, "");
        const change = only(changes, text);
        const found = [...text.matchAll(numeral)].map((m) => value(m[0]));
        if (!metric || !change || found.length !== 2) continue;
        const [k, n] = [Math.min(...found), Math.max(...found)];
        const supported = (when ? [when[0]] : [1, 3, 7]).some((days) =>
          known.has([days, metric[0], change[0], k, n, cohort[0]].join(" ")),
        );
        expect({ ...row, supported }).toEqual(row);
        extra.delete(row);
        covered.set(split, (covered.get(split) ?? 0) + 1);
      }
  expect(extra.size).toBe(0);
  expect(covered.get("train")).toBeGreaterThan(7000);
  expect(covered.get("validation")).toBeGreaterThan(700);
  expect(covered.get("test")).toBeGreaterThan(700);
});
