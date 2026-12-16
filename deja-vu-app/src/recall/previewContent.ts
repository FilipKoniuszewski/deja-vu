import type { reportObservations } from "./reportObservations";
import type { SessionOutcome } from "./trainingSummary";
import type { Scores } from "../checkin/morning";
import type { Horizon, Outcomes } from "./outcomes";

type Observations = ReturnType<typeof reportObservations>;

const contexts = {
  "Low load": "Low-load days",
  "Typical load": "Typical-load days",
  "High load": "High-load days",
  "1 workout": "After one workout",
  "2+ workouts": "After 2+ workouts",
  "No workouts found": "After days with no recorded workout",
  "All matched days": "Across similar mornings",
};

export function reportPreview(observations: Observations, horizon: Horizon) {
  const training = observations.find((o) => "sessions" in o);
  const recovery = observations.filter((o) => "pairs" in o);
  if (!recovery.length) return { training, recovery: null };

  const rested = recovery.find((o) => o.metric === "rested");
  return {
    training,
    recovery: {
      context: contexts[recovery[0].context],
      rested,
      estimated: recovery.some((o) => o.estimatedLoad),
      metrics: recovery.flatMap((o) => {
        if (o.metric === "rested") return [];
        const hrv = o.metric === "hrv";
        const change = Number(o.mean.toFixed(1));
        return [
          {
            observation: o,
            text: heartSentence(hrv, change, o.total, horizon),
          },
        ];
      }),
    },
  };
}

function heartSentence(
  hrv: boolean,
  change: number,
  count: number,
  horizon: Horizon,
) {
  const when =
    horizon === 1
      ? hrv
        ? "the next morning"
        : "the next day"
      : horizon + " days later";
  const name = hrv ? "HRV" : "resting heart rate";
  const amount = Math.abs(change) + (hrv ? " ms" : " bpm");
  const difference =
    change === 0
      ? "unchanged (" + amount + ")"
      : amount + (change > 0 ? " higher" : " lower");
  return `Across ${count} comparisons, your ${name} was ${difference} on average ${when}.`;
}

export type Evidence = {
  report: Outcomes;
  sessions: readonly SessionOutcome[];
  scores?: ReadonlyMap<number, Scores>;
};

export function supportingDays(
  observation: Observations[number],
  { report, sessions, scores }: Evidence,
) {
  if ("sessions" in observation) {
    const days = new Map<number, SessionOutcome[]>();
    for (const { date, id } of observation.sessions) {
      const session = sessions.find((s) => s.id === id);
      if (session?.rating) days.set(date, [...(days.get(date) ?? []), session]);
    }
    return Array.from(days, ([date, workouts]) => ({ date, workouts }));
  }
  const metric = observation.metric;
  return observation.pairs.flatMap(({ date, followUp }) => {
    const row = report.rows.find(
      (r) => r.date === date && r.followUp === followUp && r.inRange,
    );
    if (!row) return [];
    const before =
      metric === "rested" ? scores?.get(date)?.rested : row[metric]?.before;
    const after =
      metric === "rested" ? scores?.get(followUp)?.rested : row[metric]?.after;
    if (before == null || after == null) return [];
    const unit =
      metric === "hrv" ? " ms" : metric === "resting" ? " bpm" : "/5";
    const delta = Number((after - before).toFixed(1));
    return [
      {
        date,
        followUp,
        before: before + unit,
        after: after + unit,
        change:
          (delta > 0 ? "+" : "") + delta + (metric === "rested" ? "" : unit),
      },
    ];
  });
}
