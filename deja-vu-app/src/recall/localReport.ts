import { shiftDay } from "../health/dayNavigation";
import { historyDays } from "./compare";
import { personalBaseline } from "./personalBaseline";
import { familiarDay, reportSections } from "./reportSections";
import type { ReportSources } from "./reportSources";
import {
  recentObservations,
  readYear,
  searchHints,
  yearMemory,
  type Search,
  type Year,
} from "./yearHistory";
import type { Snapshot } from "./dailySnapshot";

type Draft = {
  text: string;
  sources?: ReportSources;
  skipped?: ("training" | "familiar")[];
};
export function enrich(
  draft: Draft,
  limited: boolean,
  recent: string[],
  hint: Search,
  year: Year,
  baseline?: Awaited<ReturnType<typeof personalBaseline>>,
): Draft {
  const { context, sections } = reportSections(draft.text);
  if (!limited && sections.some((s) => s.title === "Looking back"))
    return draft;
  const past = recentObservations(recent);
  const memory = sections.find((s) => s.title === "Something familiar");
  const date = familiarDay(memory?.detail);
  const repeated =
    date !== undefined && !!memory && past.repeated(date, memory.body);
  const training = sections.find((s) => s.title === "Training");
  const direct =
    hint.question === "difficulty" || hint.question === "satisfaction";
  const useBaseline =
    baseline &&
    (direct ||
      (!past.training(baseline.body) &&
        (!training || past.training(training.body))));
  const alternative =
    (!memory || repeated) && !direct
      ? yearMemory(year.memories, recent)
      : undefined;
  const skipped: NonNullable<Draft["skipped"]> = [];
  if (!training && baseline && !useBaseline && past.training(baseline.body))
    skipped.push("training");
  if (
    !direct &&
    !alternative &&
    year.memories.length &&
    (!memory || (repeated && useBaseline))
  )
    skipped.push("familiar");
  if (!useBaseline && !alternative)
    return skipped.length ? { ...draft, skipped } : draft;
  const parts = [context];
  if (useBaseline) parts.push("Training\n" + baseline.body);
  else if (training) parts.push("Training\n" + training.body);
  const recovery = sections.find((s) => s.title === "Recovery");
  if (recovery) parts.push("Recovery\n" + recovery.body);
  if (alternative) parts.push(alternative);
  else if (memory && !repeated)
    parts.push("Something familiar\n" + memory.detail + "\n" + memory.body);
  return {
    ...(skipped.length ? { skipped } : {}),
    text: parts.join("\n\n"),
    sources: useBaseline
      ? { ...draft.sources, Training: baseline.sources }
      : draft.sources,
  };
}

export async function localReport(
  snapshot: Snapshot,
  raw: unknown,
  draft: Draft,
  note: string,
  signal: AbortSignal,
  recent: () => Promise<string[]>,
) {
  const {
    day: { date },
    entry: { summaries, search },
  } = snapshot;
  if (!summaries || !search.scoresToday || !raw || typeof raw !== "object")
    return draft;
  const hint = searchHints(
    "search" in raw ? raw.search : null,
    note,
    search.scoresToday,
  );
  if (!hint || signal.aborted) return draft;
  const limited = "limited" in raw && raw.limited === true;
  const history = await recent().catch(() => []);
  const year = await readYear(
    date,
    summaries,
    search.priorMornings,
    hint,
    signal,
  );
  const baseline = await personalBaseline(year.rated, hint, async (ids) => {
    if (signal.aborted) return [];
    const { readLoadRecords } = await import("../health/workouts");
    return readLoadRecords(
      shiftDay(date, -historyDays),
      date,
      signal,
      undefined,
      ids,
    );
  }).catch(() => undefined);
  return signal.aborted
    ? draft
    : enrich(draft, limited, history, hint, year, baseline);
}
