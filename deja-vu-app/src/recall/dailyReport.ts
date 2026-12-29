import { recordedTraining } from "./recordedTraining";
import { localComparison, withinDeadline } from "./localComparison";
import {
  dailyExperience,
  workoutTiming,
  type DailyExperience,
} from "./dailyExperience";
import { comparableSleepingHR } from "../health/metrics";
import {
  assembleReportContext,
  type ReportContextInput,
} from "./reportContext";
import {
  eligibleForReport,
  recoveryQuality,
  workoutQuality,
} from "./reportQuality";
import { baselineContext, signedPercent } from "./baselineContext";
import type { WorkoutSummaries } from "../health/workouts";
import { feedbackRevision, readFeedback } from "../checkin/store";
import {
  trainingHrvComparison,
  minimumPairedDays,
  minimumRatedSessions,
  minimumRatedDays,
  historicalFeedback,
  savedRating,
  trainingSummary,
  workoutObservation,
  workoutCountBand,
  type SessionOutcome,
} from "./trainingSummary";
import { shiftDay } from "../health/dayNavigation";
import {
  type Loads,
  minimumRecoveryPairs,
  readReportMornings,
} from "./recovery";
import type { Morning } from "./compare";
import type { MorningSearch } from "./search";
import type { Scores } from "../checkin/morning";
import type { jointRecovery } from "./jointRecovery";
import {
  restedObservation,
  selectContext,
  selectedHrvObservation,
} from "./reportObservations";
import { dailyLoadSummary } from "./dailyLoad";
import {
  matchedWorkoutCounts,
  nextMorningHrv,
  pairedRestedText,
  recoveryText,
} from "./morningReport";
import { outcomes, reportHistory } from "./outcomes";

type Day = Morning & { refreshedAt: Date };
type Result = NonNullable<MorningSearch["result"]>;
export type SavedSearch = {
  version: string;
  search: MorningSearch;
  final?: Result;
  loads?: { result: Result; values: Loads };
  personal?: {
    result: Result;
    scores: ReadonlyMap<number, Scores>;
    incomplete: boolean;
  };
  training?: {
    result: Result;
    revision: number;
    ratedSessions: number | null;
    incomplete: boolean;
    observation: ReturnType<typeof workoutObservation>;
    groups: ReturnType<typeof trainingSummary>;
    experience?: DailyExperience;
    retryExperience: boolean;
    overlapping: boolean;
  };
  summaries: WorkoutSummaries | null;
};

// Day objects live for a single HealthKit snapshot, including tab switches.
const saved = new WeakMap<Day, SavedSearch>();
export async function dailySearch(
  day: Day,
  version: string,
  signal: AbortSignal,
  find: (day: Day, signal: AbortSignal) => Promise<MorningSearch>,
) {
  if (signal.aborted) throw new Error("Search cancelled");
  const cached = saved.get(day);
  if (cached?.version === version && !cached.search.incompleteCheckIns)
    return cached;
  const search = await find(day, signal);
  if (signal.aborted) throw new Error("Search cancelled");
  const entry: SavedSearch = {
    version,
    search,
    summaries: cached?.summaries ?? null,
  };
  saved.set(day, entry);
  return entry;
}

// Settle one ranking before reading outcomes or generating a report. A slow
// optional HealthKit pass must not block Daily or change the dates afterwards.
export async function finalizeRanking(
  entry: SavedSearch,
  day: Morning,
  includeTraining: boolean,
  signal: AbortSignal,
  timeoutMs = 6000,
) {
  const initial = entry.search.result;
  if (signal.aborted || !initial) return;
  if (entry.final) return entry.final;
  if (
    !initial.available ||
    (!includeTraining && comparableSleepingHR(day) === null)
  ) {
    entry.final = initial;
    return initial;
  }

  const refinement = await localComparison(
    signal,
    (child) => entry.search.refine(child, includeTraining),
    timeoutMs,
  );
  if (signal.aborted) return;
  entry.final ??=
    refinement.status === "completed" ? (refinement.value ?? initial) : initial;
  return entry.final;
}

export async function dailyWorkouts(
  entry: SavedSearch,
  signal: AbortSignal,
  read: (signal: AbortSignal) => Promise<WorkoutSummaries>,
) {
  if (signal.aborted || entry.summaries) return;
  const summaries = await read(signal).catch(() => null);
  if (!signal.aborted && summaries) entry.summaries = summaries;
}

export async function dailyRecovery(
  entry: SavedSearch,
  reference: number,
  signal: AbortSignal,
) {
  const result = entry.final ?? entry.search.result;
  if (
    !result ||
    result.matches.length < minimumRecoveryPairs ||
    (entry.personal?.result === result && !entry.personal.incomplete)
  )
    return;
  const { scores, incomplete } = await readReportMornings(
    result.matches,
    reference,
    signal,
    undefined,
    [1],
  );
  if (signal.aborted || (entry.final ?? entry.search.result) !== result) return;
  entry.personal = { result, scores, incomplete };
}

async function scoreRated(
  dates: Set<number>,
  ids: Set<string>,
  signal: AbortSignal,
) {
  const { readLoadRecords } = await import("../health/workouts");
  if (signal.aborted) return [];
  return readLoadRecords(
    Math.min(...dates),
    shiftDay(Math.max(...dates), 1),
    signal,
    dates,
    ids,
  );
}

export async function dailyTraining(
  entry: SavedSearch,
  reference: number,
  signal: AbortSignal,
  score = scoreRated,
  read = readFeedback,
) {
  const result = entry.final ?? entry.search.result;
  const revision = feedbackRevision();
  if (
    !result ||
    !entry.summaries ||
    signal.aborted ||
    (entry.training?.result === result &&
      entry.training.revision === revision &&
      !entry.training.retryExperience &&
      !entry.training.incomplete)
  )
    return;
  const workoutsById = new Map<string, { date: number; end: number }>();
  const timing = workoutTiming(entry.summaries);
  let overlapping = false;
  for (const { date } of result.matches) {
    const workouts = entry.summaries.get(date) ?? [];
    for (const { id, end } of workouts) {
      if (timing.overlaps.has(id)) overlapping = true;
      else workoutsById.set(id, { date, end });
    }
  }
  const items = [...workoutsById];
  const ratings = new Map<string, SessionOutcome["rating"]>();
  const rated = new Set<string>();
  const dates = new Set<number>();
  let failed = false;
  const readRatings =
    items.length >= minimumRatedSessions &&
    new Set(items.map(([, workout]) => workout.date)).size >= minimumRatedDays;
  if (readRatings) {
    for (let i = 0; i < items.length; i += 8) {
      if (signal.aborted) return;
      await Promise.all(
        items.slice(i, i + 8).map(async ([id, { date, end }]) => {
          const feedback = await read(id).catch(() => {
            failed = true;
            return null;
          });
          const rating = savedRating(
            historicalFeedback(feedback, end, reference),
          );
          ratings.set(id, rating);
          if (rating) {
            rated.add(id);
            dates.add(date);
          }
        }),
      );
    }
  }
  const stale = () =>
    signal.aborted ||
    revision !== feedbackRevision() ||
    (entry.final ?? entry.search.result) !== result;
  if (stale()) return;
  let groups: ReturnType<typeof trainingSummary> = [];
  if (rated.size >= minimumRatedSessions && dates.size >= minimumRatedDays) {
    const records = await score(dates, rated, signal);
    if (stale()) return;
    const sessions = records.map((record) => ({
      ...record,
      rating: ratings.get(record.id) ?? null,
    }));
    const report = outcomes(result.matches, [], reference, 1);
    groups = trainingSummary(report, sessions);
    if (records.some((r) => r.issue === "heartRead" || r.issue === "settings"))
      failed = true;
  }
  const observation = workoutObservation(groups, "ratedOnly");
  let retryExperience = false;
  const experience =
    observation || failed
      ? undefined
      : await dailyExperience(
          reference,
          result,
          entry.search,
          timing,
          ratings,
          read,
        ).catch(() => {
          // A separate example cannot invalidate the group or block a report.
          retryExperience = true;
          return undefined;
        });
  if (stale()) return;
  entry.training = {
    result,
    revision,
    groups,
    observation,
    experience,
    retryExperience,
    overlapping,
    incomplete: failed,
    ratedSessions: readRatings && !failed ? rated.size : null,
  };
}

export function nextDayReport(
  entry: SavedSearch,
  result: Result,
  reference: number,
) {
  const history = reportHistory(entry.search.history);
  return outcomes(result.matches, history, reference, 1);
}

async function loadHistory(
  dates: Set<number>,
  signal: AbortSignal,
  summaries: WorkoutSummaries,
  required: number,
): Promise<Loads | null> {
  const { readRecoveryLoads } = await import("./readTrainingOutcomes");
  return readRecoveryLoads(dates, signal, summaries, required);
}

export async function dailyRecoveryLoads(
  entry: SavedSearch,
  reference: number,
  signal: AbortSignal,
  read = loadHistory,
  timeoutMs = 3000,
) {
  const result = entry.final ?? entry.search.result;
  const summaries = entry.summaries;
  if (!result || !summaries || signal.aborted || entry.loads?.result === result)
    return;
  // All horizons share the same load labels. An absent next-day reading
  // still counts toward coverage and says nothing about days three and seven.
  const dates = new Set<number>();
  for (const { date } of result.matches) {
    if (shiftDay(date, 1) < reference && summaries.get(date)?.length)
      dates.add(date);
  }
  const minimum = Math.min(minimumPairedDays, minimumRecoveryPairs);
  if (dates.size < minimum) return;
  const request = await withinDeadline(
    signal,
    (child) => read(dates, child, summaries, minimum),
    timeoutMs,
  );
  if (
    request.status !== "completed" ||
    !request.value ||
    signal.aborted ||
    (entry.final ?? entry.search.result) !== result
  )
    return;
  entry.loads = { result, values: request.value };
}

function dailyInputs(entry: SavedSearch, result: Result, reference: number) {
  const next = nextDayReport(entry, result, reference);
  const loads = entry.loads?.result === result ? entry.loads.values : undefined;
  const personal =
    entry.personal?.result === result ? entry.personal : undefined;
  const training =
    entry.training?.result === result &&
    entry.training.revision === feedbackRevision()
      ? entry.training
      : undefined;
  const summaries = entry.summaries;
  const count = summaries
    ? (date: number) => workoutCountBand(summaries.get(date)?.length ?? 0)
    : undefined;
  const selected = selectContext(
    next,
    personal?.scores ?? new Map(),
    count,
    loads,
  );
  return { next, selected, loads, personal, training };
}

// Local, on demand only. Never rebuild a ranking from partial workout records.
export function dailyReportContext(
  day: Day,
  version: string,
  week: ReportContextInput["week"],
  expected?: SavedSearch,
) {
  const entry = saved.get(day);
  if (!entry || entry.version !== version || (expected && entry !== expected))
    return null;
  const result = entry.final ?? entry.search.result;
  if (!result?.matches.length) return null;
  const { selected, loads, personal, training } = dailyInputs(
    entry,
    result,
    day.date,
  );
  return assembleReportContext({
    reference: {
      date: day.date,
      minutes: day.minutes,
      partial: day.partial,
      hrv: day.hrv,
      count: day.count,
      resting: null,
    },
    scoresToday: entry.search.scoresToday,
    week,
    matches: result.matches,
    selected,
    loads,
    workout: training?.observation ?? null,
    ratedSessions: training?.ratedSessions ?? null,
    recordedSessions: entry.summaries
      ? matchedWorkoutCounts(result.matches, entry.summaries).total
      : null,
    incompleteScores: personal?.incomplete,
    incompleteFeedback: training?.incomplete,
  });
}

export function dailyReportQuality(entry: SavedSearch, reference: number) {
  const result = entry.final ?? entry.search.result;
  if (!result?.matches.length) return null;
  const { next, selected, loads, personal, training } = dailyInputs(
    entry,
    result,
    reference,
  );
  return {
    recovery: recoveryQuality(
      selected,
      next.horizon,
      loads,
      personal?.incomplete,
    ),
    workout: workoutQuality(
      training?.observation ?? null,
      training?.incomplete,
    ),
  };
}

function recoveryPreview({
  next,
  selected,
  loads,
  personal,
}: ReturnType<typeof dailyInputs>) {
  const quality = recoveryQuality(
    selected,
    next.horizon,
    loads,
    personal?.incomplete,
  );
  const rating = quality.ratings.find((r) => r.metric === "rested")!;
  const rested = eligibleForReport(rating.rating)
    ? restedObservation(selected, next.horizon, loads)
    : null;
  const observation = eligibleForReport(quality.hrv)
    ? selectedHrvObservation(selected, next.horizon, loads)
    : null;
  const heart = nextMorningHrv(observation);
  const estimated = observation?.estimatedLoad || rested?.estimatedLoad;
  const shared = observation?.joint.find((item) => item.metric === "rested");
  const paired =
    shared &&
    !shared.ratingOnly &&
    !personal?.incomplete &&
    eligibleForReport(rating.joint)
      ? pairedRestedText(shared.byChange, shared.total)
      : undefined;
  const recovery = recoveryText(
    selected.context,
    paired ?? [rested?.text, heart].filter(Boolean).join(" "),
    !!estimated,
  );
  if (!observation) return { recovery };
  const average = Number(observation.mean.toFixed(1));
  const sign = average > 0 ? "+" : average < 0 ? "−" : "";
  const { baseline } = observation;
  return {
    recovery,
    ...(observation.joint.length && { joint: observation.joint }),
    ...(paired && shared?.hrvOnly ? { hrvPairCount: observation.total } : {}),
    averageHrv: sign + Math.abs(average) + " ms",
    ...(baseline && {
      baseline,
      nextVsPrior:
        baseline.count === observation.total
          ? signedPercent(baseline.after)
          : undefined,
    }),
  };
}

export function hrvByLoad(
  next: ReturnType<typeof outcomes>,
  summaries: WorkoutSummaries | null,
  loads?: Loads,
) {
  if (!summaries || !loads) return;
  const groups = new Map(loads);
  for (const { date } of next.rows) {
    if (!summaries.get(date)?.length)
      groups.set(date, { name: "No workouts found", estimated: false });
  }
  return loadComparison(next, groups);
}

export function loadComparison(
  next: ReturnType<typeof outcomes>,
  groups: Loads,
) {
  const comparison = trainingHrvComparison(
    dailyLoadSummary(next, groups).groups,
    1,
  );
  if (!comparison?.bars.length) return;
  return comparison.bars.map(({ name, label, value }) => {
    const pairs = next.rows
      .flatMap(({ date, followUp, hrv, relativeHrv }) => {
        const load = groups.get(date);
        if (!hrv || load?.name !== name) return [];
        return [
          {
            date,
            followUp,
            ...(relativeHrv && { relativeHrv }),
            ...("previousWeek" in load &&
              load.previousWeek != null && { previousWeek: load.previousWeek }),
            before: hrv.before,
            after: hrv.after,
            estimated: "estimated" in load && load.estimated,
          },
        ];
      })
      .sort((a, b) => b.date - a.date);
    return {
      name,
      label,
      value,
      pairs,
      startingHrv: Number(
        (
          pairs.reduce((sum, pair) => sum + pair.before, 0) / pairs.length
        ).toFixed(1),
      ),
      nextHrv: Number(
        (
          pairs.reduce((sum, pair) => sum + pair.after, 0) / pairs.length
        ).toFixed(1),
      ),
      estimated: pairs.some((pair) => pair.estimated),
    };
  });
}

export type DailyPreview = {
  headline: string;
  checkInSummary?: string;
  closeCheckIns?: number;
  experience?: DailyExperience;
  workoutSummary?: string;
  training?: string | null;
  recovery?: string;
  joint?: NonNullable<ReturnType<typeof jointRecovery>>[];
  hrvPairCount?: number;
  averageHrv?: string;
  nextVsPrior?: string;
  baseline?: NonNullable<ReturnType<typeof baselineContext>>;
  byLoad?: ReturnType<typeof hrvByLoad>;
};

export function dailyPreview(
  entry: SavedSearch,
  reference: number,
): DailyPreview {
  const result = entry.final ?? entry.search.result;
  if (!result?.matches.length) {
    const checked = result?.available;
    if (!checked) return { headline: "No comparable mornings yet." };
    return {
      headline:
        checked === 1
          ? "The only comparable morning wasn’t a close match."
          : `No close matches among ${checked} earlier mornings.`,
    };
  }
  const inputs = dailyInputs(entry, result, reference);
  const { next, loads, training } = inputs;
  const mornings = result.matches.length;
  const workouts = entry.summaries;
  const headline =
    mornings === 1 ? "1 similar morning" : mornings + " similar mornings";
  const followUp = recoveryPreview(inputs);
  let workoutSummary: string | undefined;
  if (workouts) {
    const { total, days } = matchedWorkoutCounts(result.matches, workouts);
    const sessions = total === 1 ? "1 workout" : total + " workouts";
    if (!training?.observation && !followUp.recovery) {
      const when =
        mornings === 1
          ? "that day"
          : days === mornings
            ? "all " + days + " days"
            : days + " of those days";
      workoutSummary = total
        ? `You logged ${sessions} on ${when}.`
        : mornings === 1
          ? "No workouts were found that day."
          : "No workouts were found on those days.";
    } else {
      workoutSummary =
        total === 0
          ? "No workouts found"
          : sessions + (days === 1 ? " on 1 day" : " across " + days + " days");
    }
  }
  const observation = training?.observation;
  const checkInDates = entry.search.incompleteRanking
    ? undefined
    : result.checkInDates;
  const compared = result.matches.filter(
    (m) => m.parts?.checkIn != null,
  ).length;
  const closeCheckIns =
    checkInDates &&
    result.matches.filter((m) => checkInDates.includes(m.date)).length;
  const checkInSummary = entry.search.incompleteRanking
    ? "Some check-ins couldn’t be read."
    : compared
      ? `${compared} ${compared === 1 ? "check-in" : "check-ins"} compared · ${closeCheckIns ?? 0} similar`
      : result.matches[0].parts
        ? "No paired check-ins in this group"
        : undefined;
  if (training?.overlapping && workoutSummary)
    workoutSummary += " · Includes overlapping recordings";
  let trainingText =
    observation?.text ??
    (workouts && !training?.experience && !training?.overlapping
      ? recordedTraining(reference, result.matches, workouts)?.body
      : undefined) ??
    null;
  if (observation?.metric === "harder" && !training?.incomplete) {
    const { harderAndSatisfied, count } = observation;
    const subset =
      harderAndSatisfied === count
        ? count === 2
          ? "both"
          : "all " + count
        : harderAndSatisfied + " of those " + count;
    trainingText += " You were satisfied with " + subset + ".";
  }
  return {
    headline,
    workoutSummary,
    ...(checkInSummary && { checkInSummary, closeCheckIns }),
    ...(training?.experience && { experience: training.experience }),
    training: trainingText,
    ...followUp,
    ...(loads && { byLoad: hrvByLoad(next, workouts, loads) }),
  };
}
