import { shiftDay } from "../health/dayNavigation";
import { historyDays } from "./compare";
import { personalBaseline } from "./personalBaseline";
import { familiarDay, reportSections } from "./reportSections";
import type { ReportSources } from "./reportSources";
import {
  readYear,
  searchHints,
  yearMemory,
  type Search,
  type Year,
} from "./yearHistory";
import type { Snapshot } from "./dailySnapshot";

type Draft = { text: string; sources?: ReportSources };
const normalized = (body: string) =>
  body.toLowerCase().replace(/\s+/g, " ").trim();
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
  const past = recent.flatMap((t) => reportSections(t).sections);
  const memory = sections.find((s) => s.title === "Something familiar");
  const date = familiarDay(memory?.detail);
  const repeated =
    date !== undefined && past.some((s) => familiarDay(s.detail) === date);
  const training = sections.find((s) => s.title === "Training");
  const repeats = (body: string) =>
    past.some(
      (s) => s.title === "Training" && normalized(s.body) === normalized(body),
    );
  const direct =
    hint.question === "difficulty" || hint.question === "satisfaction";
  const useBaseline =
    baseline &&
    (direct ||
      (!repeats(baseline.body) &&
        (limited || (training && repeats(training.body)))));
  const alternative =
    (limited || repeated) && !direct && !useBaseline
      ? yearMemory(year.memories, recent)
      : undefined;
  if (!useBaseline && !alternative) return draft;
  const parts = [context];
  if (useBaseline) parts.push("Training\n" + baseline.body);
  else if (training) parts.push("Training\n" + training.body);
  const recovery = sections.find((s) => s.title === "Recovery");
  if (recovery) parts.push("Recovery\n" + recovery.body);
  if (alternative) parts.push(alternative);
  else if (memory && !repeated)
    parts.push("Something familiar\n" + memory.detail + "\n" + memory.body);
  return {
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
