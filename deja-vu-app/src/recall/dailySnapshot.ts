import { completeExperience, sharedConcerns } from "../checkin/experience";
import { followUps } from "./followUps";
import { reportHistory } from "./outcomes";
import {
  readFeedback,
  readMorning,
  feedbackRevision,
  morningRevision,
} from "../checkin/store";
import { eligibleMorning, localDay, type Entry } from "../checkin/morning";
import { shiftDay } from "../health/dayNavigation";
import { zoneRevision } from "../health/zoneStore";
import type { RecentLoad } from "../health/recentLoad";
import type { Consent } from "../pairing/privacy";
import {
  dailyReportContext,
  nextDayReport,
  type SavedSearch,
} from "./dailyReport";
import { extendContext } from "./reportContextV2";
import {
  minimumPairedDays,
  workoutCountBand,
  historicalFeedback,
  savedRating,
  type SessionOutcome,
} from "./trainingSummary";

export type Snapshot = {
  day: Parameters<typeof dailyReportContext>[0];
  entry: SavedSearch;
  result: NonNullable<SavedSearch["final"]>;
  feedback: number;
  week: RecentLoad["week"] | null;
};

export function currentSnapshot({ day, entry, result, feedback }: Snapshot) {
  return (
    entry.version === morningRevision() + "-" + zoneRevision() &&
    feedback === feedbackRevision() &&
    (entry.final ?? entry.search.result) === result &&
    localDay(new Date(day.date)) === localDay(new Date())
  );
}

async function batches<T>(
  items: T[],
  signal: AbortSignal,
  read: (item: T) => Promise<void>,
) {
  for (let i = 0; i < items.length; i += 8) {
    if (signal.aborted) return;
    await Promise.all(items.slice(i, i + 8).map(read));
  }
}

// Reuse the selected Daily groups. Workout summaries do not classify unrated sessions.
export async function dailySnapshot(
  snapshot: Snapshot,
  consent: Consent,
  signal: AbortSignal,
) {
  const { day, entry, result, week } = snapshot;
  const summaries = entry.summaries;
  const stale = () => signal.aborted || !currentSnapshot(snapshot);
  if (
    !consent.reports ||
    !summaries ||
    stale() ||
    entry.search.incompleteRanking ||
    entry.personal?.incomplete ||
    entry.training?.incomplete
  )
    return null;
  const base = dailyReportContext(
    day,
    entry.version,
    week?.complete ? week : null,
    entry,
  );
  if (!base) return null;
  const today = await readMorning(localDay(new Date(day.date)));
  if (!today || stale()) return null;
  const entries = new Map<number, Entry>([[day.date, today]]);
  const { training, nextMorning } = base.context;
  const sparse = !training && !nextMorning.hrv && !nextMorning.ratings.length;
  const sessions: Pick<
    SessionOutcome,
    "id" | "activity" | "start" | "rating" | "note"
  >[] = [];
  const relevance = new Map<string, number>();
  const longer = consent.notes && result.matches.length >= minimumPairedDays;
  if (sparse || consent.notes) {
    const dates = new Set<number>();
    for (const { date } of result.matches) {
      dates.add(date);
      const after = shiftDay(date, 1);
      if (after < day.date) dates.add(after);
    }
    const required = new Set(dates);
    if (longer)
      for (const { date } of result.matches) {
        for (const offset of [3, 7]) {
          const after = shiftDay(date, offset);
          if (after < day.date) dates.add(after);
        }
      }
    await batches([...dates], signal, async (date) => {
      const entry = await readMorning(localDay(new Date(date))).catch(
        (error) => {
          if (required.has(date)) throw error;
          return null;
        },
      );
      if (entry) entries.set(date, entry);
    });
    const workouts = result.matches.flatMap(
      ({ date }) => summaries.get(date) ?? [],
    );
    const now = Date.now();
    const current =
      consent.notes && eligibleMorning(today, day.date, now)
        ? today.scores
        : undefined;
    await batches(workouts, signal, async (workout) => {
      const { id, activity, start } = workout;
      const feedback = historicalFeedback(
        await readFeedback(id),
        workout.end,
        day.date,
      );
      if (current) {
        const date = shiftDay(start, 0);
        const earlier = completeExperience(
          entries.get(date) ?? null,
          date,
          workout,
          feedback,
          now,
        );
        if (earlier) relevance.set(id, sharedConcerns(current, earlier));
      }
      sessions.push({
        id,
        activity,
        start,
        rating: savedRating(feedback),
        note: consent.notes ? feedback?.note : undefined,
      });
    });
  }
  if (stale()) return null;
  sessions.sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
  const later = longer
    ? followUps(
        result.matches,
        reportHistory(entry.search.history),
        day.date,
        entries,
        (date) => workoutCountBand(summaries.get(date)?.length ?? 0),
        entry.loads?.result === result ? entry.loads.values : undefined,
      )
    : undefined;
  const data = extendContext(
    { reference: day, matches: result.matches, entries, sessions },
    consent,
    () => base,
    consent.notes
      ? {
          matches: result.matches,
          relevance,
          nextDay: nextDayReport(entry, result, day.date),
        }
      : undefined,
    later?.summaries,
  );
  if (!data) return null;
  // Identifiers stay local, including when two different match sets yield equal counts.
  return {
    context: data.context,
    localDates: data.localDates,
    followUpSources: later?.sources,
    identity: JSON.stringify([
      today.status === "saved" ? today.updatedAt : "skip",
      [...data.localDates],
      [...data.localWorkouts],
      later?.sources,
      data.context,
    ]),
  };
}
