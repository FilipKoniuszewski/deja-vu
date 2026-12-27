import { recordedTraining } from "./recordedTraining";
import { comparableSleepingHR } from "../health/metrics";
import {
  assembleReportContext,
  type ReportContextInput,
} from "./reportContext";
import { jointQuality, recoveryQuality, workoutQuality } from "./reportQuality";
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
import type { Morning, compareMornings } from "./compare";
import type { searchMornings } from "./search";
import type { Scores } from "../checkin/morning";
import type { jointRecovery } from "./jointRecovery";
import {
  restedObservation,
  selectContext,
  selectedHrvObservation,
} from "./reportObservations";
import { dailyLoadSummary } from "./dailyLoad";
import { matchedWorkoutCounts, nextMorningHrv } from "./morningReport";
import { outcomes, reportHistory } from "./outcomes";

type Day = Morning & { refreshedAt: Date };
type Search = Awaited<ReturnType<typeof searchMornings>>;
type Result = NonNullable<ReturnType<typeof compareMornings>>;
export type SavedSearch = {
  version: string;
  search: Search;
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
  };
  summaries: WorkoutSummaries | null;
};

// Day objects live for a single HealthKit snapshot, including tab switches.
const saved = new WeakMap<Day, SavedSearch>();
export async function dailySearch(
  day: Day,
  version: string,
  signal: AbortSignal,
  find: (day: Day, signal: AbortSignal) => Promise<Search>,
) {
  if (signal.aborted) throw new Error("Search cancelled");
  const cached = saved.get(day);
  if (cached?.version === version) return cached;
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

  const controller = new AbortController();
  const cancel = () => controller.abort();
  const stopped = new Promise<null>((resolve) => {
    controller.signal.addEventListener("abort", () => resolve(null), {
      once: true,
    });
  });
  signal.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(cancel, timeoutMs);
  try {
    const next = await Promise.race([
      entry.search.refine(controller.signal, includeTraining).catch(() => null),
      stopped,
    ]);
    if (signal.aborted) return;
    entry.final ??= next ?? initial;
    return entry.final;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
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
  // A retry can add paired dates that were absent while Keychain was locked.
  entry.loads = undefined;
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
      !entry.training.incomplete)
  )
    return;
  const workoutsById = new Map<string, { date: number; end: number }>();
  for (const { date } of result.matches)
    for (const { id, end } of entry.summaries.get(date) ?? [])
      workoutsById.set(id, { date, end });
  const items = [...workoutsById];
  const ratings = new Map<string, SessionOutcome["rating"]>();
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
          if (rating) {
            ratings.set(id, rating);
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
  let observation = null;
  if (ratings.size >= minimumRatedSessions && dates.size >= minimumRatedDays) {
    const records = await score(dates, new Set(ratings.keys()), signal);
    if (stale()) return;
    const sessions = records.map((record) => ({
      ...record,
      rating: ratings.get(record.id) ?? null,
    }));
    const report = outcomes(result.matches, [], reference, 1);
    observation = workoutObservation(
      trainingSummary(report, sessions),
      "ratedOnly",
    );
    if (records.some((r) => r.issue === "heartRead" || r.issue === "settings"))
      failed = true;
  }
  entry.training = {
    result,
    revision,
    observation,
    incomplete: failed,
    ratedSessions: readRatings && !failed ? ratings.size : null,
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
): Promise<Loads> {
  const { readRecoveryLoads } = await import("./readTrainingOutcomes");
  return readRecoveryLoads(dates, signal, summaries, required);
}

export async function dailyRecoveryLoads(
  entry: SavedSearch,
  reference: number,
  signal: AbortSignal,
  read = loadHistory,
) {
  const result = entry.final ?? entry.search.result;
  const summaries = entry.summaries;
  if (!result || !summaries || signal.aborted || entry.loads?.result === result)
    return;
  const report = nextDayReport(entry, result, reference);
  const scores =
    entry.personal?.result === result
      ? entry.personal.scores
      : new Map<number, Scores>();
  const count = (date: number) =>
    workoutCountBand(summaries.get(date)?.length ?? 0);
  const all = selectContext(report, scores);
  const byCount = selectContext(report, scores, count);
  const useRatings = all.rested.length >= minimumRecoveryPairs;
  const minimum = useRatings ? minimumRecoveryPairs : minimumPairedDays;
  const primary = useRatings ? "rested" : "hrv";
  const headlineMinimum =
    byCount.context === "All matched days" ? minimum : byCount[primary].length;
  const hasWorkouts = ({ date }: { date: number }) =>
    !!summaries.get(date)?.length;
  const trainingPairs = all.hrv.filter(hasWorkouts).length;
  const emptyPairs = all.hrv.length - trainingPairs;
  // A separate HRV comparison can qualify even when the headline uses
  // check-ins or a larger workout-count group.
  const comparisonMinimum =
    emptyPairs >= minimumPairedDays ? minimumPairedDays : 2 * minimumPairedDays;
  const canCompare = trainingPairs >= comparisonMinimum;
  const canLead = all[primary].filter(hasWorkouts).length >= headlineMinimum;
  if (!canCompare && !canLead) return;
  const required =
    canCompare && canLead
      ? Math.min(headlineMinimum, comparisonMinimum)
      : canCompare
        ? comparisonMinimum
        : headlineMinimum;
  const dates = new Set(
    (canLead ? [...all.hrv, ...all.rested] : all.hrv)
      .filter(hasWorkouts)
      .map((row) => row.date),
  );
  const values = await read(dates, signal, summaries, required);
  if (signal.aborted || (entry.final ?? entry.search.result) !== result) return;
  entry.loads = { result, values };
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

// Prefer one unambiguous combination without choosing a direction in advance.
function pairedRestedText(
  shared: NonNullable<ReturnType<typeof jointRecovery>>,
  possible: number,
) {
  const { byChange, total, estimatedLoad } = shared;
  const quality = jointQuality(total, possible, estimatedLoad, false);
  if (quality.placement === "details" || quality.placement === "omit") return;
  const heart = { higher: "rose", unchanged: "was unchanged", lower: "fell" };
  const rating = {
    better: "more rested",
    same: "just as rested",
    worse: "less rested",
  };
  let text: string | undefined;
  for (const change of ["higher", "unchanged", "lower"] as const) {
    for (const score of ["better", "same", "worse"] as const) {
      const count = byChange[change][score];
      if (count * 2 < total) continue;
      if (text) return; // Two equally frequent combinations.
      text = `Your HRV ${heart[change]} and you felt ${rating[score]} in ${count} of ${total} comparisons with both measures.`;
    }
  }
  return text;
}

function recoveryPreview({
  next,
  selected,
  loads,
  personal,
}: ReturnType<typeof dailyInputs>) {
  const rested = restedObservation(selected, next.horizon, loads);
  const observation = selectedHrvObservation(selected, next.horizon, loads);
  const heart = nextMorningHrv(observation);
  const prefixes = {
    "All matched days": null,
    "1 workout": "After days with one recorded workout",
    "2+ workouts": "After days with multiple recorded workouts",
    "No workouts found": "After days with no recorded workouts",
    "Low load": "After low-load days",
    "Typical load": "After typical-load days",
    "High load": "After high-load days",
  };
  const prefix = prefixes[selected.context];
  const estimated = observation?.estimatedLoad || rested?.estimatedLoad;
  const shared = observation?.joint.find((item) => item.metric === "rested");
  const paired =
    shared && !shared.ratingOnly && !personal?.incomplete
      ? pairedRestedText(shared, selected.inRangeDays)
      : undefined;
  let recovery = paired ?? [rested?.text, heart].filter(Boolean).join(" ");
  if (prefix && recovery) {
    recovery =
      prefix + ", " + recovery.charAt(0).toLowerCase() + recovery.slice(1);
  }
  if (estimated) recovery += " Includes estimated loads.";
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
  let trainingText =
    observation?.text ??
    (workouts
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
    training: trainingText,
    ...followUp,
    ...(loads && { byLoad: hrvByLoad(next, workouts, loads) }),
  };
}
