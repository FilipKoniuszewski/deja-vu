import { complete, type Scores } from "../checkin/morning";
import type { RecentLoad } from "../health/recentLoad";
import { outcomes, type DailyReading } from "./outcomes";
import type { Loads } from "./recovery";
import {
  selectContext,
  selectedHrvObservation,
  selectedRating,
} from "./reportObservations";
import { recoveryQuality, workoutQuality } from "./reportQuality";
import {
  trainingSummary,
  workoutCountsByDate,
  workoutObservation,
  type SessionOutcome,
} from "./trainingSummary";

export type ReportContextInput = {
  reference: DailyReading & { minutes: number | null };
  week: RecentLoad["week"] | null;
  matches: readonly { date: number; hrvBaseline?: number | null }[];
  history: readonly DailyReading[];
  scores: ReadonlyMap<number, Scores>;
  loads?: Loads;
  sessions?: readonly SessionOutcome[];
  incompleteScores?: boolean;
  incompleteFeedback?: boolean;
};

function eligible(q: ReturnType<typeof workoutQuality>) {
  return q.placement === "headline" || q.placement === "caveat";
}

function checkIn(scores?: Scores) {
  if (!scores || !complete(scores)) return null;
  const { energy, rested, soreness, motivation } = scores;
  return { energy, rested, soreness, motivation };
}

// Fictional trials have full session records. Daily only scores rated sessions.
export function reportContext(input: ReportContextInput) {
  const { reference, matches, history, scores, loads, sessions } = input;
  const report = outcomes(matches, history, reference.date, 1);
  const selected = selectContext(
    report,
    scores,
    sessions && workoutCountsByDate(sessions),
    loads,
  );
  const groups = sessions && trainingSummary(report, sessions);
  const workout = groups ? workoutObservation(groups) : null;
  return assembleReportContext({
    reference,
    matches,
    week: input.week,
    scoresToday: scores.get(reference.date),
    selected,
    loads,
    workout,
    incompleteScores: input.incompleteScores,
    incompleteFeedback: input.incompleteFeedback,
    ratedSessions: groups ? groups.reduce((sum, g) => sum + g.rated, 0) : null,
    recordedSessions: groups
      ? groups.reduce((sum, g) => sum + g.sessions, 0)
      : null,
  });
}

type Evidence = Omit<ReportContextInput, "history" | "scores" | "sessions"> & {
  scoresToday?: Scores;
  selected: ReturnType<typeof selectContext>;
  workout: ReturnType<typeof workoutObservation>;
  ratedSessions: number | null;
  recordedSessions: number | null;
};

export function assembleReportContext(input: Evidence) {
  const { reference, matches, week, loads, selected, workout } = input;
  const sources = new Map<number, string>();
  for (const { date } of matches) {
    if (date >= reference.date || sources.has(date))
      throw new Error("Expected distinct earlier mornings");
    sources.set(date, "m" + (sources.size + 1));
  }
  const source = ({ date }: { date: number }) => {
    const id = sources.get(date);
    if (!id) throw new Error("Observation outside selected mornings");
    return id;
  };
  const quality = recoveryQuality(selected, 1, loads, input.incompleteScores);
  const heart = selectedHrvObservation(selected, 1, loads);
  const feedback = workoutQuality(workout, input.incompleteFeedback);
  const ratings = quality.ratings.flatMap(
    ({ metric, rating, joint, jointBaseline }) => {
      if (!eligible(rating)) return [];
      const observation = selectedRating(metric, selected, 1, loads);
      const shared = heart?.joint.find((item) => item.metric === metric);
      const { better, same, worse } = observation;
      return [
        {
          metric,
          coverage: rating,
          better,
          same,
          worse,
          sources: observation.pairs.map(source),
          ...(shared &&
            eligible(joint) && {
              withHrv: {
                coverage: joint,
                byChange: shared.byChange,
                sources: shared.pairs.map((p) => source(p.hrv)),
                ...(eligible(jointBaseline) && {
                  relativeToPrior: {
                    coverage: jointBaseline,
                    byBaseline: shared.byBaseline,
                    sources: shared.pairs
                      .filter((p) => p.hrv.relativeHrv)
                      .map((p) => source(p.hrv)),
                  },
                }),
              },
            }),
        },
      ];
    },
  );
  const context = {
    version: 1 as const,
    reference: {
      sleepMinutes: reference.partial ? null : reference.minutes,
      hrvMs: reference.partial || reference.count === 0 ? null : reference.hrv,
      restingBpm: reference.resting,
      scoresOutOfFive: checkIn(input.scoresToday),
      previousSevenDays: week && {
        points: week.points,
        measured: week.measured,
        sessions: week.sessions,
        complete: week.complete,
        estimated: week.estimated,
      },
    },
    similarMornings: sources.size,
    coverage: {
      groupPairedCheckIns: selected.rested.length,
      groupPairedHrv: selected.hrv.length,
      ratedSessions: input.ratedSessions,
      incompleteCheckInRead: !!input.incompleteScores,
      incompleteFeedbackRead: !!input.incompleteFeedback,
    },
    recordedSessions: input.recordedSessions,
    training:
      workout && eligible(feedback)
        ? {
            intensity: workout.name,
            coverage: feedback,
            ratedDays: workout.ratedDays,
            difficulty: workout.difficulty,
            satisfaction: workout.satisfaction,
            harderAndSatisfied: workout.harderAndSatisfied,
            sources: workout.sessions.map(source),
          }
        : null,
    nextMorning: {
      group: selected.context,
      inRangeDays: selected.inRangeDays,
      hrv:
        heart && eligible(quality.hrv)
          ? {
              coverage: quality.hrv,
              meanChangeMs: heart.mean,
              higher: heart.higher,
              unchanged: heart.unchanged,
              lower: heart.lower,
              sources: heart.pairs.map(source),
              ...(heart.baseline &&
                eligible(quality.baseline) && {
                  relativeToPrior28Days: {
                    coverage: quality.baseline,
                    meanAfterPercent: heart.baseline.after,
                    sources: heart.pairs
                      .filter((p) => p.relativeHrv)
                      .map(source),
                  },
                }),
            }
          : null,
      ratings,
    },
    limits: [
      "Describe past observations only. Avoid causes, predictions and training advice.",
      "Use each observation's own counts. Mention caveats. Missing workouts do not establish rest.",
      "Only joint counts support co-occurrence. Higher HRV does not establish better recovery.",
      "Scores run from 1 to 5. Lower soreness and higher other ratings count as better.",
    ],
  };
  return {
    context,
    localDates: new Map([...sources].map(([date, id]) => [id, date])),
  };
}
export type ReportContextV1 = ReturnType<typeof reportContext>["context"];
