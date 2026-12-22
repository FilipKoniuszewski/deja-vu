import { checkInCutoff, readMorning, readFeedback } from "../checkin/store";
import { localDay } from "../checkin/morning";
import { historyStore } from "../history/device";
import { readEarlierMornings, readMorningRates } from "../health/readHealth";
import { workoutSummaries } from "../health/workouts";
import { shiftDay } from "../health/dayNavigation";
import { vault } from "../pairing/vault";
import { privateOrigin } from "../pairing/origin";
import { pendingSync } from "../sync/device";
import { findMemory, type Exchange } from "../sync/recall";
import { morningCutoffs } from "./search";
import { experience } from "./experience";
import { currentSnapshot, type Snapshot } from "./dailySnapshot";

export async function recallDay(
  address: string,
  snapshot: Snapshot,
  note: string,
  exchange: Exchange,
  signal: AbortSignal,
) {
  const origin = privateOrigin(address);
  const { day, entry } = snapshot;
  const stale = () => signal.aborted || !currentSnapshot(snapshot);
  if (!origin || stale()) return;
  await pendingSync();
  if (stale()) return;
  const { health, ratings } = morningCutoffs(
    day.date,
    day.refreshedAt,
    checkInCutoff(localDay(new Date(day.date)), day.refreshedAt),
  );
  const { sync } = await historyStore();
  const found = await findMemory(
    sync,
    readMorning,
    vault,
    origin,
    day.date,
    ratings,
    note,
    exchange,
    signal,
  );
  if (!found || stale()) return;
  const { check, source } = found;
  if (!source) return { check };
  const recalled = await experience(
    source,
    day.date,
    {
      health: async (date) => {
        const end = shiftDay(date, 1);
        const fromSnapshot = entry.search.history.find((n) => n.date === date);
        if (fromSnapshot)
          return {
            night: fromSnapshot,
            resting: entry.search.rates?.get(date),
          };
        const limit = new Date(date);
        limit.setHours(
          health.getHours(),
          health.getMinutes(),
          health.getSeconds(),
          health.getMilliseconds(),
        );
        const [nights, rates] = await Promise.all([
          readEarlierMornings(end, 1, health, signal),
          readMorningRates(date, limit).catch(() => undefined),
        ]);
        return { night: nights[0], resting: rates?.get(date) };
      },
      workouts: async (date) =>
        entry.summaries?.has(date)
          ? entry.summaries
          : workoutSummaries(date, shiftDay(date, 1), signal),
      feedback: readFeedback,
      morning: readMorning,
    },
    signal,
  );
  if (stale()) return;
  return {
    check,
    ...(recalled && { recalled: { ...recalled, localDate: source.date } }),
  };
}
