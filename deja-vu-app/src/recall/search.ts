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
import { localDay, type Scores } from "../checkin/morning";
import { readMorning, checkInCutoff } from "../checkin/store";
import { compareMornings, historyDays, type Morning } from "./compare";

export async function checkIns(cutoff: Date, signal: AbortSignal) {
  const scores = new Map<number, Scores>();
  async function read(offset: number) {
    const date = shiftDay(+cutoff, -offset);
    const limit = new Date(date);
    limit.setHours(
      cutoff.getHours(),
      cutoff.getMinutes(),
      cutoff.getSeconds(),
      cutoff.getMilliseconds(),
    );
    const entry = await readMorning(localDay(limit)).catch(() => null);
    if (
      entry?.status === "saved" &&
      +new Date(entry.recordedAt) >= date &&
      +new Date(entry.recordedAt) <= +limit &&
      +new Date(entry.updatedAt) <= +limit
    )
      scores.set(date, entry.scores);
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
  return scores;
}
export async function searchMornings(
  day: Morning & { refreshedAt: Date },
  signal: AbortSignal,
) {
  const cutoff = new Date(
    Math.min(
      +checkInCutoff(localDay(new Date(day.date)), day.refreshedAt),
      new Date(day.date).setHours(12),
    ),
  );
  const count = historyDays + baselineDays;
  const [history, rates, scores] = await Promise.all([
    readEarlierMornings(day.date, count, cutoff, signal),
    readMorningRates(shiftDay(day.date, -count), cutoff).catch(() => undefined),
    checkIns(cutoff, signal),
  ]);
  if (signal.aborted) throw new Error("Search cancelled");
  const result = compareMornings(day, history, { rates, scores });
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
            history
              .slice(0, historyDays)
              .filter((n) => n.hrv && n.minutes && !n.partial),
            signal,
          ).catch(() => undefined)
        : undefined,
    ]);
    if (signal.aborted || (!records && !sleepingRates?.size)) return null;
    if (sleepingRates?.size && day.sleeping != null)
      sleepingRates.set(day.date, day.sleeping);
    return compareMornings(day, history, {
      rates,
      scores,
      records,
      sleepingRates,
    });
  }
  return { history, result, refine };
}
