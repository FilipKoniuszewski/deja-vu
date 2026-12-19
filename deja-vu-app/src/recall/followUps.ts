import {
  complete,
  eligibleMorning,
  localDay,
  type Entry,
  type Scores,
} from "../checkin/morning";
import { outcomes, type DailyReading } from "./outcomes";
import {
  selectContext,
  selectedRating,
  type Context,
} from "./reportObservations";
import { recoveryQuality } from "./reportQuality";
import type { Loads } from "./recovery";
import type { SourceGroup } from "./reportSources";

type Metric = "hrv" | keyof Scores;
export type FollowUp = {
  horizon: 3 | 7;
  group: Context;
  possible: number;
  observations: {
    metric: Metric;
    higher: number;
    lower: number;
    unchanged: number;
    estimated: boolean;
  }[];
};

// Reuse Explore's fixed matches, exact calendar pairs and coverage thresholds.
// Only aggregate counts go into the report request. The paired dates stay local.
export function followUps(
  matches: readonly { date: number }[],
  history: readonly DailyReading[],
  reference: number,
  entries: ReadonlyMap<number, Entry>,
  count?: Parameters<typeof selectContext>[2],
  loads?: Loads,
) {
  const scores = new Map<number, Scores>();
  for (const [day, entry] of entries) {
    if (
      day < reference &&
      eligibleMorning(entry, day, new Date(day).setHours(12)) &&
      complete(entry.scores)
    )
      scores.set(day, entry.scores);
  }
  const summaries: FollowUp[] = [];
  const sources: SourceGroup[] = [];
  for (const horizon of [3, 7] as const) {
    const report = outcomes(matches, history, reference, horizon);
    const selected = selectContext(report, scores, count, loads);
    const quality = recoveryQuality(selected, horizon, loads);
    const observations: FollowUp["observations"] = [];
    function add(
      metric: Metric,
      pairs: readonly { date: number; change: number }[],
      coverage: typeof quality.hrv,
    ) {
      if (coverage.placement !== "headline" && coverage.placement !== "caveat")
        return;
      const higher = pairs.filter((p) => p.change > 0).length;
      const lower = pairs.filter((p) => p.change < 0).length;
      observations.push({
        metric,
        higher,
        lower,
        unchanged: pairs.length - higher - lower,
        estimated: coverage.reasons.includes("estimated"),
      });
      sources.push({
        metric,
        horizon,
        days: pairs.map((p) => localDay(new Date(p.date))),
      });
    }
    add(
      "hrv",
      selected.hrv.flatMap((r) =>
        r.hrv ? [{ date: r.date, change: r.hrv.change }] : [],
      ),
      quality.hrv,
    );
    for (const { metric, rating } of quality.ratings) {
      add(
        metric,
        selectedRating(metric, selected, horizon, loads).pairs,
        rating,
      );
    }
    if (observations.length)
      summaries.push({
        horizon,
        group: selected.context,
        possible: selected.inRangeDays,
        observations,
      });
  }
  return { summaries, sources };
}
