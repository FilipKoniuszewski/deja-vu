import { baselineContext } from "./baselineContext";
import { meanPairChange, type Horizon, type Outcomes } from "./outcomes";
import type { Loads } from "./recovery";
import type { Context } from "./reportObservations";
import { minimumPairedDays } from "./trainingSummary";

// Group selection and exact calendar pairing happen upstream. Keep the evidence
// local and unrounded so both reports can explain the same observation.
export function hrvObservation(
  rows: Outcomes["rows"],
  context: Context,
  horizon: Horizon,
  loads?: Loads,
) {
  const pairs = rows.flatMap(
    ({ date, followUp, inRange, hrv, relativeHrv }) => {
      if (!inRange || !hrv) return [];
      const load = loads?.get(date);
      return [
        {
          date,
          followUp,
          ...hrv,
          relativeHrv,
          estimatedLoad:
            load?.name === context && "estimated" in load && load.estimated,
        },
      ];
    },
  );
  const total = pairs.length;
  if (total < minimumPairedDays) return null;
  const higher = pairs.filter((p) => p.change > 0).length;
  const lower = pairs.filter((p) => p.change < 0).length;
  return {
    metric: "hrv" as const,
    unit: "ms" as const,
    context,
    horizon,
    total,
    higher,
    lower,
    unchanged: total - higher - lower,
    mean: meanPairChange(pairs),
    baselineCount: pairs.filter((p) => p.relativeHrv).length,
    baseline: baselineContext(pairs),
    estimatedLoad: pairs.some((p) => p.estimatedLoad),
    pairs,
  };
}

export type HrvObservation = NonNullable<ReturnType<typeof hrvObservation>>;
