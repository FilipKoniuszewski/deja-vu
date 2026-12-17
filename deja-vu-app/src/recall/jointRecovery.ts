import type { HrvObservation } from "./hrvObservation";
import { ratingDirection, type ratingObservation } from "./recovery";

const counts = () => ({ better: 0, same: 0, worse: 0 });

export function matchingRating(rating: ReturnType<typeof ratingObservation>) {
  const byDate = new Map(rating.pairs.map((pair) => [pair.date, pair]));
  return ({ date, followUp }: { date: number; followUp: number }) => {
    const score = byDate.get(date);
    return score?.followUp === followUp ? score : undefined;
  };
}

// HRV direction and position relative to the prior average are separate facts.
// Neither assigns a quality score to recovery.
export function jointRecovery(
  hrv: HrvObservation,
  rating: ReturnType<typeof ratingObservation>,
) {
  if (hrv.context !== rating.context || hrv.horizon !== rating.horizon)
    return null;
  const match = matchingRating(rating);
  const byChange = { higher: counts(), unchanged: counts(), lower: counts() };
  const byBaseline = { above: counts(), at: counts(), below: counts() };
  let baselineCount = 0;
  const pairs = hrv.pairs.flatMap((heart) => {
    const score = match(heart);
    if (!score) return [];
    const direction = ratingDirection(score.change, rating.lowerIsBetter);
    const change = heart.change;
    byChange[change > 0 ? "higher" : change < 0 ? "lower" : "unchanged"][
      direction
    ]++;
    const relative = heart.relativeHrv?.after;
    if (relative != null) {
      baselineCount++;
      byBaseline[relative > 0 ? "above" : relative < 0 ? "below" : "at"][
        direction
      ]++;
    }
    return [{ hrv: heart, rating: score }];
  });
  if (!pairs.length) return null;
  return {
    metric: rating.metric,
    context: hrv.context,
    horizon: hrv.horizon,
    total: pairs.length,
    hrvOnly: hrv.total - pairs.length,
    ratingOnly: rating.total - pairs.length,
    byChange,
    baselineCount,
    byBaseline,
    estimatedLoad: pairs.some(
      (p) => p.hrv.estimatedLoad || p.rating.estimatedLoad,
    ),
    pairs,
  };
}
