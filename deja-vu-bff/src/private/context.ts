import { z } from "zod";

const count = z.number().int().min(0).max(1000);
const reading = z.number().finite().nonnegative().nullable();
const score = z.number().int().min(1).max(5);
const scores = z
  .object({ energy: score, rested: score, soreness: score, motivation: score })
  .strict();
const note = z
  .string()
  .max(240)
  .refine((value) => !!value.trim())
  .optional();
const check = z
  .object({
    source: z.string().regex(/^c[1-9]\d?$/),
    scoresOutOfFive: scores,
    note,
  })
  .strict();
const source = z.string().regex(/^m([1-9]|1\d|20)$/);
const workout = z
  .object({
    source: z.string().regex(/^w[1-9]\d{0,2}$/),
    activity: z.string().regex(/^[A-Za-z][A-Za-z ]{0,63}$/),
    difficulty: z
      .enum(["Easier than expected", "As expected", "Harder than expected"])
      .optional(),
    satisfaction: z.enum(["Satisfied", "Neutral", "Disappointed"]).optional(),
    note,
  })
  .strict()
  .refine(
    (w) => !!w.difficulty === !!w.satisfaction && !!(w.note || w.difficulty),
  );
const experience = z
  .object({
    source,
    recordedSessions: count.nullable(),
    morning: check.optional(),
    nextMorning: check.optional(),
    workouts: z.array(workout).max(100),
  })
  .strict();
const coverage = z
  .object({
    placement: z.enum(["caveat", "headline"]),
    total: count.min(3),
    possible: count.nullable(),
    reasons: z
      .array(
        z.enum([
          "atMinimum",
          "unknownCoverage",
          "partialCoverage",
          "estimated",
          "incompleteRead",
        ]),
      )
      .max(5),
  })
  .strict()
  .refine(
    (c) =>
      c.possible === null ||
      (c.total <= c.possible && 2 * c.total >= c.possible),
  );
const sample = { coverage, sources: z.array(source).max(20) };
const training = z
  .object({
    coverage,
    sources: z.array(source).max(1000),
    intensity: z.enum(["Easy", "Moderate", "Hard"]),
    ratedDays: count.min(2),
    difficulty: z
      .object({
        "Easier than expected": count,
        "As expected": count,
        "Harder than expected": count,
      })
      .strict(),
    satisfaction: z
      .object({ Satisfied: count, Neutral: count, Disappointed: count })
      .strict(),
    harderAndSatisfied: count,
  })
  .strict()
  .nullable();
const hrv = z
  .object({
    ...sample,
    meanChangeMs: z.number().finite(),
    higher: count,
    unchanged: count,
    lower: count,
    relativeToPrior28Days: z
      .object({ ...sample, meanAfterPercent: z.number().finite() })
      .strict()
      .optional(),
  })
  .strict()
  .nullable();
const changes = { better: count, same: count, worse: count };
const row = z.object(changes).strict();
const rating = z
  .object({
    ...sample,
    ...changes,
    metric: z.enum(["energy", "soreness", "motivation", "rested"]),
    withHrv: z
      .object({
        ...sample,
        byChange: z
          .object({ higher: row, unchanged: row, lower: row })
          .strict(),
        relativeToPrior: z
          .object({
            ...sample,
            byBaseline: z.object({ above: row, at: row, below: row }).strict(),
          })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
const recalled = z
  .object({
    note: z.string().trim().min(1).max(240),
    scores,
    sleepMinutes: reading,
    hrvMs: reading,
    restingBpm: reading,
    recordedSessions: count.nullable(),
    workouts: z
      .array(
        z
          .object({
            activity: z.string().regex(/^[A-Za-z][A-Za-z ]{0,63}$/),
            difficulty: z
              .enum([
                "Easier than expected",
                "As expected",
                "Harder than expected",
              ])
              .optional(),
            satisfaction: z
              .enum(["Satisfied", "Neutral", "Disappointed"])
              .optional(),
          })
          .strict()
          .refine((w) => !!w.difficulty === !!w.satisfaction),
      )
      .max(8),
    nextScores: scores.optional(),
  })
  .strict()
  .refine((r) => r.workouts.length <= (r.recordedSessions ?? 0));
const localMemory = z
  .object({
    source,
    sleepMinutes: reading,
    hrvMs: reading,
    scores: scores.optional(),
    note,
    workout: z
      .object({
        activity: z.string().regex(/^[A-Za-z][A-Za-z ]{0,63}$/),
        difficulty: z
          .enum(["Easier than expected", "As expected", "Harder than expected"])
          .optional(),
        satisfaction: z
          .enum(["Satisfied", "Neutral", "Disappointed"])
          .optional(),
        note,
      })
      .strict()
      .refine((w) => !!w.difficulty === !!w.satisfaction)
      .optional(),
    energyChange: z.number().int().min(-4).max(4).nullable(),
    hrvChangeMs: z.number().finite().nullable(),
  })
  .strict()
  .refine((m) => {
    if (!m.scores && (m.note || m.energyChange !== null)) return false;
    if (m.scores && m.energyChange !== null) {
      const next = m.scores.energy + m.energyChange;
      if (next < 1 || next > 5) return false;
    }
    return !!(m.scores || m.workout?.difficulty || m.workout?.note);
  });
const groupName = z.enum([
  "All matched days",
  "Low load",
  "Typical load",
  "High load",
  "1 workout",
  "2+ workouts",
  "No workouts found",
]);
const followUp = z
  .object({
    horizon: z.union([z.literal(3), z.literal(7)]),
    group: groupName,
    possible: count.min(3).max(20),
    observations: z
      .array(
        z
          .object({
            metric: z.enum([
              "hrv",
              "rested",
              "energy",
              "soreness",
              "motivation",
            ]),
            higher: count,
            lower: count,
            unchanged: count,
            estimated: z.boolean(),
          })
          .strict(),
      )
      .min(1)
      .max(5),
  })
  .strict();
const context = z
  .object({
    version: z.literal(2),
    reference: z
      .object({
        sleepMinutes: reading,
        hrvMs: reading,
        restingBpm: reading,
        scoresOutOfFive: scores.nullable(),
        note,
        previousSevenDays: z
          .object({
            sessions: count.min(1),
            measured: count,
            points: z.number().finite().positive(),
            complete: z.literal(true),
            estimated: z.boolean(),
          })
          .strict()
          .refine((w) => w.sessions === w.measured)
          .nullable(),
      })
      .strict(),
    laterCheckIn: z
      .object({
        updatedLocalTime: z
          .string()
          .regex(/^(12:[0-5]\d|1[3-9]:[0-5]\d|2[0-3]:[0-5]\d)$/),
        scoresOutOfFive: scores,
        note,
      })
      .strict()
      .optional(),
    similarMornings: count.min(1).max(20),
    recordedSessions: count.nullable(),
    coverage: z
      .object({
        groupPairedCheckIns: count,
        groupPairedHrv: count,
        ratedSessions: count.nullable(),
        incompleteCheckInRead: z.boolean(),
        incompleteFeedbackRead: z.boolean(),
      })
      .strict(),
    training,
    followUps: z.array(followUp).min(1).max(2).optional(),
    nextMorning: z
      .object({
        group: groupName,
        inRangeDays: count,
        hrv,
        ratings: z.array(rating).max(4),
      })
      .strict(),
    // Do not forward client-supplied writing instructions.
    limits: z
      .array(z.string().max(250))
      .max(10)
      .transform(() => undefined),
    recalled: recalled.optional(),
    localMemories: z.array(localMemory).min(1).max(5).optional(),
    experiences: z.array(experience).max(20),
  })
  .strict();

export type Context = z.infer<typeof context>;
const sum = (values: Record<string, number>) =>
  Object.values(values).reduce((a, b) => a + b, 0);
const unique = (values: string[]) => new Set(values).size === values.length;

function consistent(c: Context, notes: boolean) {
  const { training: t, nextMorning: n, reference: r, experiences: items } = c;
  if (c.recalled && (!notes || !r.note)) return false;
  // Zod can run refinements even after a numeric range check fails.
  if (
    !Number.isInteger(c.similarMornings) ||
    c.similarMornings < 1 ||
    c.similarMornings > 20
  )
    return false;
  if (
    (c.coverage.ratedSessions ?? 0) > (c.recordedSessions ?? 0) ||
    items.reduce((total, e) => total + (e.recordedSessions ?? 0), 0) >
      (c.recordedSessions ?? 0) ||
    c.coverage.groupPairedCheckIns > n.inRangeDays ||
    c.coverage.groupPairedHrv > n.inRangeDays
  )
    return false;
  const matches = Array.from(
    { length: c.similarMornings },
    (_, i) => "m" + (i + 1),
  );
  if (
    c.localMemories &&
    (!notes ||
      !unique(c.localMemories.map((m) => m.source)) ||
      c.localMemories.some((m) => !matches.includes(m.source)) ||
      c.localMemories.filter((m) => m.workout).length >
        (c.recordedSessions ?? 0))
  )
    return false;
  const workouts = items.flatMap((e) => e.workouts);
  if (
    !notes &&
    (r.note ||
      c.laterCheckIn?.note ||
      items.some((e) => e.morning?.note || e.nextMorning?.note) ||
      workouts.some((w) => w.note))
  )
    return false;
  if ((!r.scoresOutOfFive && r.note) || (c.laterCheckIn && r.scoresOutOfFive))
    return false;
  if (
    !unique(items.map((e) => e.source)) ||
    !unique(workouts.map((w) => w.source))
  )
    return false;
  const checks = new Map<string, string>();
  for (const e of items) {
    if (
      !matches.includes(e.source) ||
      (!e.morning && !e.workouts.length && !e.nextMorning?.note) ||
      e.workouts.length > (e.recordedSessions ?? 0)
    )
      return false;
    for (const entry of [e.morning, e.nextMorning]) {
      if (!entry) continue;
      const value = JSON.stringify(entry);
      if (checks.has(entry.source) && checks.get(entry.source) !== value)
        return false;
      checks.set(entry.source, value);
    }
  }
  if (t) {
    const total = t.coverage.total;
    const harder = t.difficulty["Harder than expected"],
      satisfied = t.satisfaction.Satisfied;
    if (
      total !== t.sources.length ||
      t.ratedDays !== new Set(t.sources).size ||
      !t.sources.every((s) => matches.includes(s)) ||
      total !== sum(t.difficulty) ||
      total !== sum(t.satisfaction) ||
      t.harderAndSatisfied > Math.min(harder, satisfied) ||
      harder + satisfied - t.harderAndSatisfied > total ||
      (t.coverage.possible ?? total) > (c.recordedSessions ?? 0) ||
      total > (c.coverage.ratedSessions ?? 0)
    )
      return false;
  }
  if (
    n.inRangeDays > c.similarMornings ||
    !unique(n.ratings.map((r) => r.metric))
  )
    return false;
  function valid(
    s: {
      sources: string[];
      coverage: { total: number; possible: number | null };
    },
    parents = matches,
  ) {
    return (
      s.coverage.possible === n.inRangeDays &&
      s.sources.length === s.coverage.total &&
      unique(s.sources) &&
      s.sources.every((id) => parents.includes(id))
    );
  }
  const h = n.hrv;
  if (
    h &&
    (h.coverage.total !== c.coverage.groupPairedHrv ||
      !valid(h) ||
      h.higher + h.unchanged + h.lower !== h.coverage.total ||
      (h.relativeToPrior28Days && !valid(h.relativeToPrior28Days, h.sources)))
  )
    return false;
  for (const rating of n.ratings) {
    const j = rating.withHrv;
    if (
      rating.coverage.total !== c.coverage.groupPairedCheckIns ||
      !valid(rating) ||
      rating.better + rating.same + rating.worse !== rating.coverage.total
    )
      return false;
    if (!j) continue;
    const shared = h?.sources.filter((s) => rating.sources.includes(s)) ?? [];
    if (!h || !valid(j, shared) || j.sources.length !== shared.length)
      return false;
    for (const direction of ["higher", "unchanged", "lower"] as const)
      if (sum(j.byChange[direction]) > h[direction]) return false;
    for (const change of ["better", "same", "worse"] as const)
      if (
        Object.values(j.byChange).reduce((n, r) => n + r[change], 0) >
        rating[change]
      )
        return false;
    if (
      Object.values(j.byChange).reduce((n, r) => n + sum(r), 0) !==
      shared.length
    )
      return false;
    const b = j.relativeToPrior;
    if (
      b &&
      (!h.relativeToPrior28Days ||
        !valid(
          b,
          shared.filter((id) => h.relativeToPrior28Days!.sources.includes(id)),
        ) ||
        Object.values(b.byBaseline).reduce((n, r) => n + sum(r), 0) !==
          b.sources.length)
    )
      return false;
  }
  if (c.followUps) {
    if (!notes || !unique(c.followUps.map((f) => String(f.horizon))))
      return false;
    for (const f of c.followUps) {
      if (
        f.possible > c.similarMornings ||
        !unique(f.observations.map((o) => o.metric))
      )
        return false;
      for (const o of f.observations) {
        const total = o.higher + o.lower + o.unchanged;
        if (total < 3 || total > f.possible || total * 2 < f.possible)
          return false;
      }
    }
  }
  return !!(t || h || n.ratings.length || items.length || c.followUps?.length);
}

export const requestSchema = z
  .object({
    id: z.string().uuid(),
    mode: z.enum(["automatic", "manual"]),
    day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    consent: z
      .object({
        reports: z.literal(true),
        notes: z.boolean(),
        verification: z.literal(true),
      })
      .strict(),
    context,
  })
  .strict()
  .refine((r) => consistent(r.context, r.consent.notes));
