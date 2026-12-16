import { hrvObservation } from "./hrvObservation";
import type { Scores } from "../checkin/morning";
import { meanPairChange, type Outcomes } from "./outcomes";
import {
  minimumRecoveryPairs,
  recoverySummary,
  restedText,
  type Loads,
} from "./recovery";
import {
  minimumPairedDays,
  trainingSummary,
  workoutCountsByDate,
  workoutObservation,
  type SessionOutcome,
} from "./trainingSummary";

type Row = Outcomes["rows"][number];
type Inputs = {
  report: Outcomes;
  sessions?: readonly SessionOutcome[];
  scores?: ReadonlyMap<number, Scores>;
  loads?: Loads;
};

// The order breaks exact coverage ties. Never rank by the observed change.
const contexts = [
  "Low load",
  "Typical load",
  "High load",
  "1 workout",
  "2+ workouts",
  "No workouts found",
] as const;
export type Context = (typeof contexts)[number] | "All matched days";

function evidence(
  context: Context,
  rows: Row[],
  scores: ReadonlyMap<number, Scores>,
) {
  const rested = rows.filter(
    (r) => scores.has(r.date) && scores.has(r.followUp),
  );
  const hrv = rows.filter((r) => r.hrv);
  const resting = rows.filter((r) => r.resting);
  return { context, rested, hrv, resting };
}

export function selectContext(
  report: Outcomes,
  scores: ReadonlyMap<number, Scores>,
  count?: ReturnType<typeof workoutCountsByDate>,
  loads?: Loads,
) {
  const rows = report.rows.filter((r) => r.inRange);
  const all = evidence("All matched days", rows, scores);
  const groups = contexts.map((context) =>
    evidence(
      context,
      rows.filter(
        ({ date }) =>
          loads?.get(date)?.name === context || count?.(date) === context,
      ),
      scores,
    ),
  );
  // Keep the strongest available kind of evidence even if it is split across groups.
  const primary =
    all.rested.length >= minimumRecoveryPairs
      ? "rested"
      : all.hrv.length >= all.resting.length
        ? "hrv"
        : "resting";
  const minimum =
    primary === "rested" ? minimumRecoveryPairs : minimumPairedDays;
  return (
    groups
      .filter((g) => g[primary].length >= minimum)
      .sort(
        (a, b) =>
          b[primary].length - a[primary].length ||
          b.hrv.length - a.hrv.length ||
          b.resting.length - a.resting.length,
      )[0] ?? all
  );
}

function dates({ date, followUp }: Row) {
  return { date, followUp };
}

// Inputs come from the same fixed matches and already eligible local check-ins.
// Missing session data must not be interpreted as zero recorded workouts.
export function reportObservations(input: Inputs) {
  const { report, sessions, scores = new Map<number, Scores>() } = input;
  const { horizon } = report;
  const groups = sessions ? trainingSummary(report, sessions) : [];
  const feedback = workoutObservation(groups);
  const training = feedback
    ? groups.find((g) => g.name === feedback.name)
    : undefined;
  const selected = selectContext(
    report,
    scores,
    sessions && workoutCountsByDate(sessions),
    input.loads,
  );
  const estimatedLoad = (rows: Row[]) =>
    rows.some(({ date }) => {
      const load = input.loads?.get(date);
      return (
        load?.name === selected.context && "estimated" in load && load.estimated
      );
    });
  const rested = recoverySummary({ rows: selected.rested }, scores).rested;
  const text = restedText(rested, horizon);
  const heart = (["hrv", "resting"] as const)
    .filter((key) => selected[key].length >= minimumPairedDays)
    .sort((a, b) => selected[b].length - selected[a].length)
    .map((metric) => {
      if (metric === "hrv")
        return hrvObservation(
          selected.hrv,
          selected.context,
          horizon,
          input.loads,
        );
      const rows = selected[metric];
      return {
        metric,
        context: selected.context,
        horizon,
        total: rows.length,
        mean: meanPairChange(rows.map((row) => row.resting!)),
        estimatedLoad: estimatedLoad(rows),
        pairs: rows.map(dates),
      };
    });
  return [
    ...(feedback && training
      ? [
          {
            ...feedback,
            count: training[feedback.metric],
            total: training.rated,
            sessions: training.evidence,
          },
        ]
      : []),
    ...(text
      ? [
          {
            metric: "rested" as const,
            context: selected.context,
            horizon,
            text,
            ...rested,
            estimatedLoad: estimatedLoad(selected.rested),
            pairs: selected.rested.map(dates),
          },
        ]
      : []),
    ...heart.filter((o) => o !== null),
  ].slice(0, 3);
}
