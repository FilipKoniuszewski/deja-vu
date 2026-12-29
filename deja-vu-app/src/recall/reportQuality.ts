import { fields } from "../checkin/morning";
import { matchingRating } from "./jointRecovery";
import type { Horizon } from "./outcomes";
import { estimatedOn, minimumRecoveryPairs, type Loads } from "./recovery";
import { selectedRating, type selectContext } from "./reportObservations";
import {
  minimumPairedDays,
  minimumRatedDays,
  minimumRatedSessions,
  type workoutObservation,
} from "./trainingSummary";

type Reason =
  | "empty"
  | "belowMinimum"
  | "sparse"
  | "atMinimum"
  | "unknownCoverage"
  | "partialCoverage"
  | "estimated"
  | "incompleteRead";

// Editorial eligibility only. The size and direction of a change never affect placement.
function assess(
  total: number,
  possible: number | null,
  minimum: number,
  estimated: boolean,
  incomplete: boolean,
  ratedDays?: number,
) {
  const reasons: Reason[] = [];
  if (!total) reasons.push("empty");
  else {
    if (total < minimum || (ratedDays != null && ratedDays < minimumRatedDays))
      reasons.push("belowMinimum");
    else if (total === minimum || ratedDays === minimumRatedDays)
      reasons.push("atMinimum");
    if (possible === null) reasons.push("unknownCoverage");
    else if (total * 2 < possible) reasons.push("sparse");
    else if (total < possible) reasons.push("partialCoverage");
    if (estimated) reasons.push("estimated");
  }
  if (incomplete) reasons.push("incompleteRead");
  const placement = !total
    ? "omit"
    : reasons.includes("belowMinimum") || reasons.includes("sparse")
      ? "details"
      : reasons.length
        ? "caveat"
        : "headline";
  return { placement, total, possible, reasons } as const;
}

export function eligibleForReport(quality: ReturnType<typeof assess>) {
  return quality.placement === "headline" || quality.placement === "caveat";
}

export function workoutQuality(
  observation: ReturnType<typeof workoutObservation>,
  incomplete = false,
) {
  return assess(
    observation?.total ?? 0,
    observation?.classifiedSessions ?? null,
    minimumRatedSessions,
    !!observation?.ratedWithEstimatedIntensity,
    incomplete,
    observation?.ratedDays,
  );
}

export function jointQuality(
  total: number,
  possible: number,
  estimated: boolean,
  incomplete: boolean,
) {
  return assess(
    total,
    possible,
    Math.max(minimumPairedDays, minimumRecoveryPairs),
    estimated,
    incomplete,
  );
}

export function recoveryQuality(
  selected: ReturnType<typeof selectContext>,
  horizon: Horizon,
  loads?: Loads,
  incompleteScores = false,
) {
  const { context, inRangeDays, hrv, resting } = selected;
  function pairs(
    rows: readonly { date: number }[],
    minimum: number,
    usesScores = false,
  ) {
    return assess(
      rows.length,
      inRangeDays,
      minimum,
      rows.some(({ date }) => estimatedOn(date, context, loads)),
      usesScores && incompleteScores,
    );
  }
  const baseline = hrv.filter((row) => row.relativeHrv);
  const ratings = fields.map(([metric]) => {
    const rating = selectedRating(metric, selected, horizon, loads);
    const match = matchingRating(rating);
    function shared(rows: typeof hrv) {
      const pairs = rows.filter(match);
      return jointQuality(
        pairs.length,
        inRangeDays,
        pairs.some(({ date }) => estimatedOn(date, context, loads)),
        incompleteScores,
      );
    }
    return {
      metric,
      rating: pairs(rating.pairs, minimumRecoveryPairs, true),
      joint: shared(hrv),
      jointBaseline: shared(baseline),
    };
  });
  return {
    context,
    horizon,
    hrv: pairs(hrv, minimumPairedDays),
    baseline: pairs(baseline, minimumPairedDays),
    resting: pairs(resting, minimumPairedDays),
    ratings,
  };
}
