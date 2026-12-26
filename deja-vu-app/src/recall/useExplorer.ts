import { useEffect, useMemo, useState } from "react";
import type { Match } from "./morningDifferences";
import { readReportMornings } from "./recovery";
import { outcomes, type DailyReading } from "./outcomes";
import { explorerDays } from "./explorerDays";

async function workouts(
  matches: Match[],
  reference: number,
  signal: AbortSignal,
) {
  const { readTrainingOutcomes } = await import("./readTrainingOutcomes");
  return readTrainingOutcomes(matches, reference, signal);
}
async function resting(matches: Match[], reference: number) {
  const { readRestingHistory } = await import("../health/readHealth");
  return readRestingHistory(Math.min(...matches.map((m) => m.date)), reference);
}
const mornings = (matches: Match[], reference: number, signal: AbortSignal) =>
  readReportMornings(matches, reference, signal, undefined, [1]);

// Each source can fail independently. Never show the previous search while a new one loads.
function useSource<T>(
  matches: Match[],
  reference: number,
  read: (
    matches: Match[],
    reference: number,
    signal: AbortSignal,
  ) => Promise<T>,
) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    matches: Match[];
    reference: number;
    data: T | null;
  }>();
  useEffect(() => {
    if (!matches.length) return;
    const controller = new AbortController();
    const { signal } = controller;
    read(matches, reference, signal)
      .catch(() => null)
      .then((data) => {
        if (!signal.aborted) setResult({ matches, reference, data });
      });
    return () => controller.abort();
  }, [matches, reference, read, attempt]);
  return {
    data:
      result?.matches === matches && result.reference === reference
        ? result.data
        : undefined,
    retry: () => {
      setResult(undefined);
      setAttempt((n) => n + 1);
    },
  };
}

export function useExplorer(
  matches: Match[],
  reference: number,
  history: DailyReading[],
) {
  const sessions = useSource(matches, reference, workouts);
  const rates = useSource(matches, reference, resting);
  const entries = useSource(matches, reference, mornings);
  const report = useMemo(
    () =>
      outcomes(
        matches,
        history.map((row) => ({
          ...row,
          resting: rates.data?.get(row.date) ?? null,
        })),
        reference,
        1,
      ),
    [matches, history, rates.data, reference],
  );
  const days = useMemo(
    () =>
      explorerDays(
        matches,
        report,
        sessions.data ?? [],
        entries.data ?? undefined,
      ),
    [matches, report, sessions.data, entries.data],
  );
  return { days, report, sessions, rates, entries };
}
