import { hrvObservation } from "./hrvObservation";
import { jointRecovery } from "./jointRecovery";
import { fields, type Scores } from "../checkin/morning";
import { meanPairChange, type Horizon, type Outcomes } from "./outcomes";
import {
  minimumRecoveryPairs,
  estimatedOn,
  ratingObservation,
  ratingPairs,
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
  const rested = ratingPairs(rows, scores);
  const hrv = rows.filter((r) => r.hrv);
  const resting = rows.filter((r) => r.resting);
  return { context, inRangeDays: rows.length, rested, hrv, resting };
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

export function selectedRating<Key extends keyof Scores>(
  key: Key,
  selected: ReturnType<typeof selectContext>,
  horizon: Horizon,
  loads?: Loads,
) {
  return ratingObservation(
    key,
    {
      context: selected.context,
      inRangeDays: selected.inRangeDays,
      ratings: selected.rested,
    },
    horizon,
    loads,
  );
}

export function selectedHrvObservation(
  selected: ReturnType<typeof selectContext>,
  horizon: Horizon,
  loads?: Loads,
) {
  const hrv = hrvObservation(selected.hrv, selected.context, horizon, loads);
  if (!hrv) return null;
  const joint = fields.flatMap(([key]) => {
    const comparison = jointRecovery(
      hrv,
      selectedRating(key, selected, horizon, loads),
    );
    return comparison ? [comparison] : [];
  });
  return { ...hrv, joint };
}

// Coverage belongs to the selected group and horizon. A missing pair does
// not tell us whether an entry was skipped, late or unavailable on this read.
export function restedObservation(
  selected: ReturnType<typeof selectContext>,
  horizon: Horizon,
  loads?: Loads,
) {
  const observation = selectedRating("rested", selected, horizon, loads);
  const text = restedText(observation, horizon);
  return text ? { ...observation, text } : null;
}

// Inputs come from the same fixed matches and already eligible local check-ins.
// Missing session data must not be interpreted as zero recorded workouts.
export function reportObservations(input: Inputs) {
  const { report, sessions, scores = new Map<number, Scores>() } = input;
  const { horizon } = report;
  const groups = sessions ? trainingSummary(report, sessions) : [];
  const feedback = workoutObservation(groups);
  const selected = selectContext(
    report,
    scores,
    sessions && workoutCountsByDate(sessions),
    input.loads,
  );
  const rested = restedObservation(selected, horizon, input.loads);
  const heart = (["hrv", "resting"] as const)
    .filter((key) => selected[key].length >= minimumPairedDays)
    .sort((a, b) => selected[b].length - selected[a].length)
    .map((metric) => {
      if (metric === "hrv")
        return selectedHrvObservation(selected, horizon, input.loads);
      const rows = selected[metric];
      return {
        metric,
        context: selected.context,
        horizon,
        total: rows.length,
        mean: meanPairChange(rows.map((row) => row.resting!)),
        estimatedLoad: rows.some(({ date }) =>
          estimatedOn(date, selected.context, input.loads),
        ),
        pairs: rows.map(({ date, followUp, resting }) => ({
          date,
          followUp,
          ...resting!,
        })),
      };
    });
  return [
    ...(feedback ? [feedback] : []),
    ...(rested ? [rested] : []),
    ...heart.filter((o) => o !== null),
  ].slice(0, 3);
}
