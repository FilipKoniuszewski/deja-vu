import { readReportMornings, recoverySummary, restedText } from "./recovery";
import type { Morning, compareMornings } from "./compare";
import type { searchMornings } from "./search";
import { morningReport } from "./morningReport";
import { outcomes } from "./outcomes";

type Day = Morning & { refreshedAt: Date };
type Search = Awaited<ReturnType<typeof searchMornings>>;
type Result = NonNullable<ReturnType<typeof compareMornings>>;
export type SavedSearch = {
  version: string;
  search: Search;
  final?: Result;
  personal?: { result: Result; text: string | null };
  summaries: Map<number, string[]> | null;
};

// Day objects live for a single HealthKit snapshot, including tab switches.
const saved = new WeakMap<Day, SavedSearch>();
export async function dailySearch(
  day: Day,
  version: string,
  signal: AbortSignal,
  find: (day: Day, signal: AbortSignal) => Promise<Search>,
  workouts: () => Promise<Map<number, string[]>>,
) {
  const cached = saved.get(day);
  if (cached?.version === version && cached.summaries) return cached;
  const [search, summaries] = await Promise.all([
    cached?.version === version ? cached.search : find(day, signal),
    cached?.summaries ?? workouts().catch(() => null),
  ]);
  if (signal.aborted) throw new Error("Search cancelled");
  const entry: SavedSearch = {
    version,
    search,
    summaries,
    final: cached?.version === version ? cached.final : undefined,
  };
  saved.set(day, entry);
  return entry;
}

export async function dailyRecovery(
  entry: SavedSearch,
  reference: number,
  signal: AbortSignal,
) {
  const result = entry.final ?? entry.search.result;
  if (!result || result.matches.length < 3 || entry.personal?.result === result)
    return;
  const { scores } = await readReportMornings(
    result.matches,
    reference,
    signal,
    undefined,
    [1],
  );
  if (signal.aborted || (entry.final ?? entry.search.result) !== result) return;
  const next = outcomes(result.matches, [], reference, 1);
  entry.personal = {
    result,
    text: restedText(recoverySummary(next, scores).rested, 1),
  };
}

export function dailyText(entry: SavedSearch, reference: number) {
  const result = entry.final ?? entry.search.result;
  if (!result?.matches.length)
    return result?.available
      ? "No close matches yet."
      : "No comparable mornings yet.";
  const history = entry.search.history.map(({ date, hrv }) => ({
    date,
    hrv,
    resting: null,
  }));
  const next = outcomes(result.matches, history, reference, 1);
  const rested = entry.personal?.result === result ? entry.personal.text : null;
  return (
    [morningReport(next, entry.summaries), rested].filter(Boolean).join(" ") ||
    (result.matches.length === 1
      ? "1 similar morning"
      : result.matches.length + " similar mornings")
  );
}
