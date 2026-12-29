import { comparableSleepingHR } from "../health/metrics";
import { baselineDays } from "../health/baseline";
import { shiftDay } from "../health/dayNavigation";
import { lookback } from "../health/recentLoad";
import {
  readEarlierMornings,
  readMorningRates,
  readSleepingRates,
} from "../health/readHealth";
import { readLoadRecords } from "../health/workouts";
import { eligibleMorning, localDay, type Scores } from "../checkin/morning";
import { readMorning, checkInCutoff } from "../checkin/store";
import {
  compareMornings,
  historyDays,
  usableMorning,
  type Morning,
} from "./compare";

export async function checkIns(cutoff: Date, signal: AbortSignal) {
  const scores = new Map<number, Scores>();
  const priorMornings = new Map<
    number,
    { scores: Scores; at: number; updatedAt: number }
  >();
  const unreadable = new Set<number>();
  async function read(offset: number) {
    const date = shiftDay(+cutoff, -offset);
    const limit = new Date(date);
    limit.setHours(
      cutoff.getHours(),
      cutoff.getMinutes(),
      cutoff.getSeconds(),
      cutoff.getMilliseconds(),
    );
    const entry = await readMorning(localDay(limit)).catch(() => {
      unreadable.add(date);
      return null;
    });
    // A previous morning can precede a workout even if it was logged later
    // on the clock than today's check-in. Keep the ranking cutoff unchanged.
    if (offset > 0 && eligibleMorning(entry, date, +cutoff))
      priorMornings.set(date, {
        scores: entry.scores,
        at: Date.parse(entry.recordedAt),
        updatedAt: Date.parse(entry.updatedAt),
      });
    if (eligibleMorning(entry, date, +limit)) scores.set(date, entry.scores);
  }
  await read(0);
  if (scores.size)
    for (let i = 1; i <= historyDays && !signal.aborted; i += 10) {
      await Promise.all(
        Array.from({ length: Math.min(10, historyDays - i + 1) }, (_, j) =>
          read(i + j),
        ),
      );
    }
  return { scores, priorMornings, unreadable };
}
// Only personal ratings may advance after a check-in. Keep the physiological
// comparison aligned with the snapshot still shown in Daily.
export function morningCutoffs(
  date: number,
  refreshedAt: Date,
  updatedAt: Date,
) {
  const noon = new Date(date).setHours(12);
  return {
    health: new Date(Math.min(+refreshedAt, noon)),
    ratings: new Date(Math.min(Math.max(+updatedAt, +refreshedAt), noon)),
  };
}

export type MorningSearch = Awaited<ReturnType<typeof searchMornings>>;

export async function searchMornings(
  day: Morning & { refreshedAt: Date },
  signal: AbortSignal,
) {
  const { health, ratings } = morningCutoffs(
    day.date,
    day.refreshedAt,
    checkInCutoff(localDay(new Date(day.date)), day.refreshedAt),
  );
  const count = historyDays + baselineDays;
  const [history, rates, { scores, priorMornings, unreadable }] =
    await Promise.all([
      readEarlierMornings(day.date, count, health, signal),
      readMorningRates(shiftDay(day.date, -count), health).catch(
        () => undefined,
      ),
      checkIns(ratings, signal),
    ]);
  if (signal.aborted) throw new Error("Search cancelled");
  const result = compareMornings(day, history, { rates, scores });
  let loads: Awaited<ReturnType<typeof readLoadRecords>> | undefined;
  async function refine(signal: AbortSignal, includeTraining = true) {
    if (signal.aborted) return null;
    const useSleep = comparableSleepingHR(day) !== null;
    const [records, sleepingRates] = await Promise.all([
      includeTraining
        ? readLoadRecords(
            shiftDay(day.date, -historyDays - lookback),
            day.date,
            signal,
          ).catch(() => undefined)
        : undefined,
      useSleep
        ? readSleepingRates(
            history.slice(0, historyDays).filter(usableMorning),
            signal,
          ).catch(() => undefined)
        : undefined,
    ]);
    if (signal.aborted || (!records && !sleepingRates?.size)) return null;
    loads = records;
    if (sleepingRates?.size && day.sleeping != null)
      sleepingRates.set(day.date, day.sleeping);
    return compareMornings(day, history, {
      rates,
      scores,
      records,
      sleepingRates,
    });
  }
  return {
    history,
    result,
    refine,
    rates,
    priorMornings,
    // Retry any failed read for year history. Only a potential comparison
    // or the reference itself can leave the ranking unfinished.
    incompleteCheckIns: unreadable.size > 0,
    incompleteRanking:
      unreadable.has(day.date) ||
      history.some((n) => unreadable.has(n.date) && usableMorning(n)),
    get loads() {
      return loads;
    },
    scoresToday: scores.get(day.date),
  };
}
