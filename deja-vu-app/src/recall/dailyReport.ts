import { recoveryQuality, workoutQuality } from "./reportQuality";
import { baselineContext, signedPercent } from "./baselineContext";
import type { WorkoutSummaries } from "../health/workouts";
import { feedbackRevision, readFeedback } from "../checkin/store";
import {
  trainingHrvComparison,
  minimumPairedDays,
  minimumRatedSessions,
  minimumRatedDays,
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
import { nextMorningHrv } from "./morningReport";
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
  const datesById = new Map<string, number>();
  for (const { date } of result.matches)
    for (const { id } of entry.summaries.get(date) ?? [])
      datesById.set(id, date);
  const items = [...datesById];
  const ratings = new Map<string, SessionOutcome["rating"]>();
  const dates = new Set<number>();
  let failed = false;
  if (
    items.length >= minimumRatedSessions &&
    new Set(datesById.values()).size >= minimumRatedDays
  ) {
    for (let i = 0; i < items.length; i += 8) {
      if (signal.aborted) return;
      await Promise.all(
        items.slice(i, i + 8).map(async ([id, date]) => {
          const rating = savedRating(
            await read(id).catch(() => {
              failed = true;
              return null;
            }),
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
  entry.training = { result, revision, observation, incomplete: failed };
}

function nextDayReport(entry: SavedSearch, result: Result, reference: number) {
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

// Keep each displayed metric's own sample. Two observations can cover different dates.
function recoveryDays(
  next: ReturnType<typeof outcomes>,
  rested: ReturnType<typeof restedObservation>,
  heart: ReturnType<typeof selectedHrvObservation>,
) {
  const ratings = new Map(rested?.pairs.map((pair) => [pair.date, pair]));
  const readings = new Map(heart?.pairs.map((pair) => [pair.date, pair]));
  return next.rows.flatMap(({ date, followUp }) => {
    const score = ratings.get(date);
    const reading = readings.get(date);
    const rating = score?.followUp === followUp ? score : undefined;
    const hrv = reading?.followUp === followUp ? reading : undefined;
    if (!rating && !hrv) return [];
    return [
      {
        date,
        followUp,
        rating,
        hrv,
        estimated: !!(rating?.estimatedLoad || hrv?.estimatedLoad),
      },
    ];
  });
}

function recoveryPreview({
  next,
  selected,
  loads,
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
  let recovery = [rested?.text, heart].filter(Boolean).join(" ");
  if (prefix && recovery) {
    recovery =
      prefix + ", " + recovery.charAt(0).toLowerCase() + recovery.slice(1);
  }
  if (estimated) recovery += " Includes estimated loads.";
  if (!rested && !observation) return { recovery };
  const days = recoveryDays(next, rested, observation);
  if (!observation) return { recovery, recoveryDays: days };
  const average = Number(observation.mean.toFixed(1));
  const sign = average > 0 ? "+" : average < 0 ? "−" : "";
  const { baseline } = observation;
  return {
    recovery,
    recoveryDays: days,
    ...(observation.joint.length && { joint: observation.joint }),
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

function hrvByLoad(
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
  recoveryDays?: ReturnType<typeof recoveryDays>;
  joint?: NonNullable<ReturnType<typeof jointRecovery>>[];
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
  if (!result?.matches.length)
    return {
      headline: result?.available
        ? "No close matches yet."
        : "No comparable mornings yet.",
    };
  const inputs = dailyInputs(entry, result, reference);
  const { next, loads, training } = inputs;
  const mornings = result.matches.length;
  const workouts = entry.summaries;
  const headline =
    mornings === 1 ? "1 similar morning" : mornings + " similar mornings";
  let workoutSummary: string | undefined;
  if (workouts) {
    const counts = result.matches.map(
      ({ date }) => workouts.get(date)?.length ?? 0,
    );
    const total = counts.reduce((sum, n) => sum + n, 0);
    const days = counts.filter((n) => n > 0).length;
    workoutSummary =
      total === 0
        ? "No workouts found"
        : (total === 1 ? "1 workout" : total + " workouts") +
          (mornings === 1
            ? " recorded"
            : days === 1
              ? " on 1 day"
              : " across " + days + " days");
  }
  const observation = training?.observation;
  let trainingText = observation?.text ?? null;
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
    ...recoveryPreview(inputs),
    ...(loads && { byLoad: hrvByLoad(next, workouts, loads) }),
  };
}
