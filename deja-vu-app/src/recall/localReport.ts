import type { RecentReport } from "../history/reportChecks";
import { sequenceRecovery } from "./sequenceRecovery";
import { readFeedback } from "../checkin/store";
import type { Explain } from "../history/reportChecks";
import { withRecordedTraining } from "./recordedTraining";
import { personalPattern, loadResponse, type Observation } from "./patterns";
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
  skipped?: ("training" | "recovery" | "familiar")[];
};
export function enrich(
  draft: Draft,
  limited: boolean,
  recent: readonly RecentReport[],
  hint: Search,
  year: Year,
  baseline?: Observation,
  response?: Observation,
  yesterday?: Parameters<typeof yearMemory>[3],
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
        (!training ||
          past.training(training.body) ||
          baseline.sources[0]?.metric === "focus")));
  const recovery = sections.find((s) => s.title === "Recovery");
  const recoveryText =
    response &&
    (response.sources[0]?.metric === "consecutive"
      ? response.body
      : "3 days later · " + response.body);
  const useResponse =
    response && recoveryText && !recovery && !past.recovery(recoveryText);
  const alternative =
    (!memory || repeated) && !direct
      ? yearMemory(year.memories, recent, year.rated, yesterday, year.mornings)
      : undefined;
  const skipped: NonNullable<Draft["skipped"]> = [];
  if (!training && baseline && !useBaseline && past.training(baseline.body))
    skipped.push("training");
  if (response && !recovery && !useResponse) skipped.push("recovery");
  if (
    !alternative &&
    ((!direct && !memory && year.memories.length) ||
      (repeated && (useBaseline || useResponse)))
  )
    skipped.push("familiar");
  if (!useBaseline && !alternative && !useResponse)
    return skipped.length ? { ...draft, skipped } : draft;
  const parts = [context];
  if (useBaseline) parts.push("Training\n" + baseline.body);
  else if (training) parts.push("Training\n" + training.body);
  if (useResponse) parts.push("Recovery\n" + recoveryText);
  else if (recovery) parts.push("Recovery\n" + recovery.body);
  if (alternative) parts.push(alternative);
  else if (memory && !repeated)
    parts.push("Something familiar\n" + memory.detail + "\n" + memory.body);
  return {
    ...(skipped.length ? { skipped } : {}),
    text: parts.join("\n\n"),
    sources:
      useBaseline || useResponse
        ? {
            ...draft.sources,
            ...(useBaseline && { Training: baseline.sources }),
            ...(useResponse && { Recovery: response.sources }),
          }
        : draft.sources,
  };
}

export async function localReport(
  snapshot: Snapshot,
  raw: unknown,
  draft: Draft,
  note: string,
  signal: AbortSignal,
  recent: () => Promise<RecentReport[]>,
  previous?: () => Promise<Parameters<typeof yearMemory>[3]>,
  index?: import("../training/readTraining").Index | null,
  explain?: Explain,
) {
  const {
    day: { date },
    entry: { summaries, search },
  } = snapshot;
  if (!summaries || !search.scoresToday || !raw || typeof raw !== "object") {
    explain?.("input");
    return draft;
  }
  const hint = searchHints(
    "search" in raw ? raw.search : null,
    note,
    search.scoresToday,
  );
  if (signal.aborted) return draft;
  // A duration such as "load over the last seven days" is not a follow-up.
  const followUp =
    /(?:\b(?:po|za|after|in)\s+(3|7|three|seven|trzech|trzy|siedem|siedmiu)\s+(?:dniach|dni|days)\b|\b(3|7|three|seven|trzy|siedem)\s+(?:dni|days)\s+(?:po|później|after|later)\b)/i.exec(
      note,
    );
  const horizon = /^(7|seven|siedem|siedmiu)$/i.test(
    followUp?.[1] ?? followUp?.[2] ?? "",
  )
    ? 7
    : 3;
  const asksLoad =
    /\bhrv\b/i.test(note) && /obciąż|\bload\b/i.test(note) && !!followUp;
  if (!hint && !asksLoad) {
    explain?.("hint");
    return draft;
  }
  const limited = "limited" in raw && raw.limited === true;
  const history = await recent().catch(() => []);
  const response =
    asksLoad ||
    (hint?.question === "experience" &&
      (hint.sport !== "none" || hint.previous !== "none"))
      ? loadResponse(
          date,
          snapshot.week,
          search.history ?? [],
          search.loads,
          asksLoad ? horizon : 3,
        )
      : undefined;
  if (asksLoad && response) {
    explain?.("load");
    const { context, sections } = reportSections(draft.text);
    if (!limited && sections.some((s) => s.title === "Looking back"))
      return draft;
    const parts = [context];
    const training = sections.find((s) => s.title === "Training");
    if (training) parts.push("Training\n" + training.body);
    parts.push("Recovery\n" + horizon + " days later · " + response.body);
    const memory = sections.find((s) => s.title === "Something familiar");
    if (memory)
      parts.push("Something familiar\n" + memory.detail + "\n" + memory.body);
    return {
      text: parts.join("\n\n"),
      sources: { ...draft.sources, Recovery: response.sources },
    };
  }
  if (!hint) {
    explain?.("hint");
    return draft;
  }
  const year = await readYear(
    date,
    summaries,
    search.priorMornings,
    hint,
    signal,
  );
  const yesterday = await previous?.().catch(() => undefined);
  const baseline =
    personalPattern(snapshot.day, search.history ?? [], year, hint) ??
    (await personalBaseline(year.rated, hint, async (ids) => {
      if (signal.aborted) return [];
      const { readLoadRecords } = await import("../health/workouts");
      return readLoadRecords(
        shiftDay(date, -historyDays),
        date,
        signal,
        undefined,
        ids,
      );
    }).catch(() => undefined));
  if (signal.aborted) return draft;
  const enriched = enrich(
    draft,
    limited,
    history,
    hint,
    year,
    baseline,
    response ??
      (hint.question === "experience" && !asksLoad
        ? sequenceRecovery(date, summaries, year.mornings)
        : undefined),
    yesterday,
  );
  if (baseline && enriched.sources?.Training !== baseline.sources)
    explain?.(
      recentObservations(history).training(baseline.body)
        ? "baselineRepeat"
        : "baselineKept",
    );
  return withRecordedTraining(
    snapshot,
    enriched,
    limited && enriched.text === draft.text,
    history,
    hint,
    index,
    signal,
    explain,
    readFeedback,
  );
}
