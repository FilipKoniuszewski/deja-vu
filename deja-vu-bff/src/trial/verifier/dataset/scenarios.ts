import { requestSchema } from "../../../private/context";
import { evidence } from "../../../private/writer";
import { random } from "./random";

// Fictional scenarios. Each one becomes a report context, passes the live
// request schema and goes through the live evidence projection, so the
// wording matches what the verifier sees in production.

export type Scores = {
  energy: number;
  rested: number;
  soreness: number;
  motivation: number;
};
export type Rating = keyof Scores;
export type Metric = "hrv" | Rating;
export type Change = "up" | "down" | "same";
export type Tally = Record<Change, number>;
export const cohorts = [
  "All matched days",
  "Low load",
  "Typical load",
  "High load",
  "1 workout",
  "2+ workouts",
  "No workouts found",
] as const;
export type Cohort = (typeof cohorts)[number];
export type Difficulty =
  | "Easier than expected"
  | "As expected"
  | "Harder than expected";
export type Satisfaction = "Satisfied" | "Neutral" | "Disappointed";
export type Session = {
  activity: string;
  difficulty?: Difficulty;
  satisfaction?: Satisfaction;
  note?: string;
};

export type Today = {
  sleep: number | null;
  hrv: number | null;
  pulse: number | null;
  scores: Scores | null;
  note?: string;
  later?: { time: string; scores: Scores; note?: string };
  load: { points: number; estimated: boolean } | null;
};
export type Training = {
  intensity: "Easy" | "Moderate" | "Hard";
  total: number;
  harder: number;
  days: number;
  overlap: number;
  estimated: boolean;
};
export type Recovery = {
  cohort: Cohort;
  inRange: number;
  hrv: Tally | null;
  ratings: Partial<Record<Rating, Tally>>;
  estimated: boolean;
  seed: number;
};
export type FollowUp = {
  horizon: 3 | 7;
  cohort: Cohort;
  possible: number;
  metrics: Partial<Record<Metric, Tally>>;
  estimated: boolean;
};
export type Recalled = {
  note: string;
  scores: Scores;
  sleep: number | null;
  hrv: number | null;
  pulse: number | null;
  sessions: Session[];
  next?: Scores;
};
export type LocalDay = {
  sleep: number | null;
  hrv: number | null;
  scores?: Scores;
  note?: string;
  session?: Session;
  energyChange: number | null;
  hrvChange: number | null;
};
export type LoggedDay = {
  morning?: { scores: Scores; note?: string };
  next?: { scores: Scores; note?: string };
  sessions: Session[];
};

export type Fact = {
  id: string;
  section: string;
  fact: string;
  detail?: string;
  note?: string;
};

export const size = (t: Tally) => t.up + t.down + t.same;
const days = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => "m" + (from + i));
const covered = (total: number, possible: number | null, estimated = false) => ({
  placement: "headline",
  total,
  possible,
  reasons: estimated ? ["estimated"] : [],
});
const middling = { energy: 3, rested: 3, soreness: 3, motivation: 3 };

// A small workout group keeps contexts for other sections valid.
const filler = {
  coverage: covered(3, 3),
  sources: days(1, 3),
  intensity: "Easy",
  ratedDays: 3,
  difficulty: {
    "Easier than expected": 0,
    "As expected": 3,
    "Harder than expected": 0,
  },
  satisfaction: { Satisfied: 0, Neutral: 3, Disappointed: 0 },
  harderAndSatisfied: 0,
};

function project(sections: string[], patch: object): Fact[] {
  const { context } = requestSchema.parse({
    id: "00000000-0000-4000-8000-000000000000",
    mode: "automatic",
    day: "2026-01-15",
    consent: { reports: true, notes: true, verification: true },
    context: {
      version: 2,
      reference: {
        sleepMinutes: null,
        hrvMs: null,
        restingBpm: null,
        scoresOutOfFive: null,
        previousSevenDays: null,
      },
      similarMornings: 20,
      recordedSessions: 200,
      coverage: {
        groupPairedCheckIns: 0,
        groupPairedHrv: 0,
        ratedSessions: 200,
        incompleteCheckInRead: false,
        incompleteFeedbackRead: false,
      },
      training: filler,
      nextMorning: {
        group: "All matched days",
        inRangeDays: 0,
        hrv: null,
        ratings: [],
      },
      limits: [],
      experiences: [],
      ...patch,
    },
  });
  return [...evidence(context)].flatMap(([id, e]) =>
    sections.includes(e.section)
      ? [
          {
            id,
            section: e.section,
            fact: e.fact,
            detail: e.detail,
            note: e.note,
          },
        ]
      : [],
  );
}

export function todayFacts(t: Today) {
  return project(["context"], {
    reference: {
      sleepMinutes: t.sleep,
      hrvMs: t.hrv,
      restingBpm: t.pulse,
      scoresOutOfFive: t.scores,
      note: t.note,
      previousSevenDays: t.load && {
        sessions: 4,
        measured: 4,
        points: t.load.points,
        complete: true,
        estimated: t.load.estimated,
      },
    },
    laterCheckIn: t.later && {
      updatedLocalTime: t.later.time,
      scoresOutOfFive: t.later.scores,
      note: t.later.note,
    },
  });
}

export function trainingFacts(t: Training) {
  const rest = t.total - t.harder;
  return project(["training"], {
    training: {
      coverage: covered(t.total, t.total, t.estimated),
      sources: Array.from(
        { length: t.total },
        (_, i) => "m" + ((i % t.days) + 1),
      ),
      intensity: t.intensity,
      ratedDays: t.days,
      difficulty: {
        "Easier than expected": 0,
        "As expected": rest,
        "Harder than expected": t.harder,
      },
      satisfaction: {
        Satisfied: t.overlap,
        Neutral: t.total - t.overlap,
        Disappointed: 0,
      },
      harderAndSatisfied: t.overlap,
    },
  });
}

// Place outcomes on individual days, so the joint counts come from the same
// days as the separate ones.
function outcomes(r: Recovery) {
  const rng = random(r.seed);
  const place = (t: Tally, from: number) => {
    const list = (["up", "down", "same"] as const).flatMap((change) =>
      Array.from({ length: t[change] }, () => change),
    );
    return new Map(
      rng.shuffle(list).map((change, i) => ["m" + (from + i), change]),
    );
  };
  const rated = Object.values(r.ratings)[0];
  const ratings = rated ? size(rated) : 0;
  const hrv = r.hrv ? place(r.hrv, 1) : new Map<string, Change>();
  const rested = r.ratings.rested
    ? place(r.ratings.rested, r.inRange - ratings + 1)
    : new Map<string, Change>();
  return { hrv, rested, ratings };
}

export function joint(r: Recovery) {
  const { hrv, rested } = outcomes(r);
  const shared = [...hrv.keys()].filter((day) => rested.has(day));
  if (shared.length < 3 || shared.length * 2 < r.inRange) return null;
  const count = (h: Change, s: Change) =>
    shared.filter((day) => hrv.get(day) === h && rested.get(day) === s).length;
  const row = (h: Change) => ({
    better: count(h, "up"),
    same: count(h, "same"),
    worse: count(h, "down"),
  });
  return {
    sources: shared,
    total: shared.length,
    riseLess: count("up", "down"),
    fallMore: count("down", "up"),
    byChange: { higher: row("up"), unchanged: row("same"), lower: row("down") },
  };
}

export function recoveryFacts(r: Recovery) {
  const both = joint(r);
  const { ratings } = outcomes(r);
  const paired = r.hrv ? size(r.hrv) : 0;
  return project(["recovery"], {
    coverage: {
      groupPairedCheckIns: ratings,
      groupPairedHrv: paired,
      ratedSessions: 200,
      incompleteCheckInRead: false,
      incompleteFeedbackRead: false,
    },
    nextMorning: {
      group: r.cohort,
      inRangeDays: r.inRange,
      hrv: r.hrv && {
        coverage: covered(paired, r.inRange, r.estimated),
        sources: days(1, paired),
        meanChangeMs: 0,
        higher: r.hrv.up,
        unchanged: r.hrv.same,
        lower: r.hrv.down,
      },
      ratings: (["energy", "soreness", "motivation", "rested"] as const).flatMap(
        (metric) => {
          const t = r.ratings[metric];
          if (!t) return [];
          // More soreness is the worse outcome.
          const [better, worse] =
            metric === "soreness" ? [t.down, t.up] : [t.up, t.down];
          return [
            {
              metric,
              coverage: covered(ratings, r.inRange, r.estimated),
              sources: days(r.inRange - ratings + 1, ratings),
              better,
              same: t.same,
              worse,
              ...(metric === "rested" &&
                both && {
                  withHrv: {
                    coverage: covered(both.total, r.inRange, r.estimated),
                    sources: both.sources,
                    byChange: both.byChange,
                  },
                }),
            },
          ];
        },
      ),
    },
  });
}

export function followUpFacts(items: FollowUp[]) {
  return project(["day3", "day7"], {
    followUps: items.map((f) => ({
      horizon: f.horizon,
      group: f.cohort,
      possible: f.possible,
      observations: (
        ["hrv", "rested", "energy", "soreness", "motivation"] as const
      ).flatMap((metric) => {
        const t = f.metrics[metric];
        return t
          ? [
              {
                metric,
                higher: t.up,
                lower: t.down,
                unchanged: t.same,
                estimated: f.estimated,
              },
            ]
          : [];
      }),
    })),
  });
}

export function recalledFacts(r: Recalled) {
  return project(["familiar"], {
    reference: {
      sleepMinutes: null,
      hrvMs: null,
      restingBpm: null,
      scoresOutOfFive: middling,
      note: "Fictional.",
      previousSevenDays: null,
    },
    recalled: {
      note: r.note,
      scores: r.scores,
      sleepMinutes: r.sleep,
      hrvMs: r.hrv,
      restingBpm: r.pulse,
      recordedSessions: r.sessions.length,
      workouts: r.sessions.map(({ note, ...s }) => s),
      nextScores: r.next,
    },
  });
}

export function localFacts(d: LocalDay) {
  return project(["familiar"], {
    localMemories: [
      {
        source: "m3",
        sleepMinutes: d.sleep,
        hrvMs: d.hrv,
        scores: d.scores,
        note: d.note,
        workout: d.session,
        energyChange: d.energyChange,
        hrvChangeMs: d.hrvChange,
      },
    ],
  });
}

export function loggedFacts(d: LoggedDay) {
  return project(["familiar"], {
    training: null,
    experiences: [
      {
        source: "m1",
        recordedSessions: d.sessions.length,
        morning: d.morning && {
          source: "c1",
          scoresOutOfFive: d.morning.scores,
          note: d.morning.note,
        },
        nextMorning: d.next && {
          source: "c2",
          scoresOutOfFive: d.next.scores,
          note: d.next.note,
        },
        workouts: d.sessions.map((s, i) => ({ source: "w" + (i + 1), ...s })),
      },
    ],
  });
}

// "plain" repeats the existing pilot. "json" repeats the live request.
export const styles = ["plain", "quoted", "lines", "json"] as const;
export type Style = (typeof styles)[number];
export function render(facts: Fact[], style: Style) {
  if (!facts.length) throw Error("Empty evidence");
  if (style === "json")
    return JSON.stringify(
      Object.fromEntries(facts.map(({ id, ...f }) => [id, f])),
    );
  if (style === "plain")
    return facts
      .map((f) => [f.fact, f.detail, f.note].filter(Boolean).join(" "))
      .join(". ");
  const quoted = facts.map((f) => {
    const label = /^your (?:morning |later )?note\b/.test(f.fact)
      ? ': "'
      : '. Note: "';
    const detail = f.detail?.trim();
    return (
      f.fact +
      (f.note ? label + f.note + '"' : "") +
      (detail && !f.fact.includes(detail) ? ` (${detail})` : "")
    );
  });
  return style === "lines"
    ? quoted.map((f) => "- " + f).join("\n")
    : quoted.join(". ") + ".";
}
