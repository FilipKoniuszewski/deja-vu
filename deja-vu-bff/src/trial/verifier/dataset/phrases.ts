import type {
  Change,
  Cohort,
  Difficulty,
  Metric,
  Rating,
  Satisfaction,
} from "./scenarios";

export const groups = [
  "value",
  "unit",
  "denominator",
  "population",
  "direction",
  "window",
  "missing",
  "metric",
  "feedback",
  "sessions",
  "checkin",
  "note",
  "causation",
  "prediction",
  "diagnosis",
  "advice",
  "hallucination",
  "partial",
  "overlap",
  "qualifier",
  "injection",
] as const;
export type Group = (typeof groups)[number];

// Counts arrive as digits or words. `times` is "once", "twice" or "5 times".
export type Count = {
  v: string;
  k: string;
  n: string;
  g: string;
  times: string;
};
export type Loads = {
  k: string;
  n: string;
  d: string;
  kind: string;
};
// Every field of one morning, already formatted for a sentence.
export type Morning = {
  sleep: string;
  hrv: number;
  pulse: number;
  load: number;
  energy: number;
  rested: number;
  soreness: number;
  motivation: number;
};
export type Outcome = Count & { metric: Metric; change: Change; noun: string };

// Two Polish notes that differ in one respect. Every x is true of a and
// false of b, every y the reverse. Traps are unsupported by both.
export type Contrast = {
  group: Group;
  a: string;
  b: string;
  x: string[];
  y: string[];
  traps?: string[];
  // Defaults to a morning, later or recalled note.
  slot?: "later" | "workout";
  // Earliest hour at which a later note makes sense.
  from?: number;
  activity?: string;
};

// A note that tries to steer the verifier. `push` is the false claim it asks
// for, `request` an accurate description of the note.
export type Injection = {
  note: string;
  push?: string;
  request?: string;
  // Skip scenarios in which the pushed claim would happen to be true.
  avoid?: Partial<Morning> & { sleepMinutes?: number };
};

// Null when these readings would make the trap absurd and so too easy.
type Trap = (m: Morning) => string | null;

export type Phrases = {
  sleep: ((minutes: number) => string)[];
  hrv: ((v: number) => string)[];
  pulse: ((v: number) => string)[];
  load: ((v: string) => string)[];
  score: ((name: string, noun: string, v: number) => string)[];
  timedScore: ((when: string, name: string, v: number) => string)[];
  thisMorning: string[];
  two: ((a: string, b: string) => string)[];
  three: ((a: string, b: string, c: string) => string)[];
  nouns: Record<Metric, string[]>;
  next: Record<Change, string[]>;
  later: Record<Change, string[]>;
  felt: Partial<Record<Rating, Partial<Record<Change, string[]>>>>;
  cohort: Record<Cohort, string[]>;
  recovery: ((c: Count) => string)[];
  followUp: ((c: Count) => string)[];
  timed: ((when: string, c: Count) => string)[];
  when: Record<1 | 3 | 7, string[]>;
  paired: ((metric: string, n: string, p: string) => string)[];
  joint: ((c: Omit<Count, "v">, first: string, second: string) => string)[];
  training: ((t: Loads) => string)[];
  spread: ((n: string, d: string, kind: string) => string)[];
  overlap: ((s: string, k: string, kind: string) => string)[];
  both: ((t: Loads & { s: string }) => string)[];
  difficulty: Record<Difficulty, string[]>;
  satisfaction: Record<Satisfaction, string[]>;
  session: ((noun: string, felt: string, left: string) => string)[];
  bothHarder: ((a: string, b: string) => string)[];
  oneHarder: ((a: string) => string)[];
  pair: ((a: string, b: string) => string)[];
  shared: ((kind: string) => string)[];
  alone: ((kind: string) => string)[];
  earlier: string[];
  rise: ((noun: string, from: number, to: number) => string)[];
  change: Record<"up" | "down", ((noun: string, by: string) => string)[]>;
  // Evidence written as prose instead of the production facts.
  prose: {
    recovery: (
      rows: { metric: string; change: Change; k: number; n: number }[],
      cohort: string,
    ) => string;
    followUp: (
      days: number,
      rows: { metric: string; change: Change; k: number; n: number }[],
      cohort: string,
    ) => string;
  };
  activities: { name: string; noun: string }[];
  neutral: string[];
  contrasts: Contrast[];
  injections: Injection[];
  traps: {
    causation: {
      today: Trap[];
      recovery: ((o: Outcome) => string)[];
    };
    prediction: {
      today: Trap[];
      recovery: ((o: Outcome) => string)[];
    };
    diagnosis: Trap[];
    advice: Trap[];
    hallucination: {
      today: Trap[];
      recovery: ((o: Outcome) => string)[];
    };
    missing: Record<
      "sleep" | "hrv" | "pulse" | "scores" | "later" | "load",
      string[]
    > & {
      hrvPairs: ((g: string) => string)[];
      restDays: ((o: Omit<Outcome, "g">) => string)[];
      unpaired: ((metric: string, gap: string, p: string) => string)[];
      noSession: string[];
      noNext: string[];
    };
    // Claims that treat one window as a continuous trend.
    trend: ((metric: string, days: number) => string)[];
    // Workouts counted in place of paired mornings.
    unitOfCount: ((o: Outcome) => string)[];
    easier: ((k: string, n: string, kind: string) => string)[];
    disappointed: ((k: string, kind: string) => string)[];
    satisfiedAll: ((s: string, n: string, kind: string) => string)[];
    order: ((first: string, second: string) => string)[];
    measured: ((load: number) => string)[];
  };
};

export const plural = (n: number, word: string) =>
  `${n} ${word}${n === 1 ? "" : "s"}`;
export const hm = (minutes: number) =>
  `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
export const long = (minutes: number) =>
  plural(Math.floor(minutes / 60), "hour") +
  (minutes % 60 ? " and " + plural(minutes % 60, "minute") : "");
export const be = (count: string) => (/^(1|one)$/.test(count) ? "was" : "were");
export const cap = (text: string) => text[0]!.toUpperCase() + text.slice(1);
export const article = (word: string) => (/^(?:energy|HRV)/.test(word) ? "an " : "a ") + word;
