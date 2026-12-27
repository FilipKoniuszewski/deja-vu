import {
  nextMorningHrv,
  pairedRestedText,
  recoveryText,
} from "./morningReport";
import type { ReportContextV2 } from "./reportContextV2";
import { reportSections } from "./reportSections";
import { reportSources } from "./reportSources";

// Only use eligible next-morning pairs from the current snapshot. Never
// restore prose from an earlier version or override a verification failure.
export function omittedRecovery(
  raw: unknown,
  text: string,
  facts: ReportContextV2,
  dates: ReadonlyMap<string, number>,
  reference: number,
) {
  if (!raw || typeof raw !== "object") return;
  const { trace, search, limited } = raw as {
    trace?: { recovery?: unknown };
    search?: { question?: unknown };
    limited?: unknown;
  };
  if (
    trace?.recovery !== "omitted" ||
    search?.question === "loadHrv3" ||
    search?.question === "loadHrv7"
  )
    return;
  const { sections } = reportSections(text);
  if (sections.some((s) => s.title === "Recovery")) return;
  const { hrv, ratings, group } = facts.nextMorning;
  if (!hrv) return;
  const rested = ratings.find((r) => r.metric === "rested");
  const shared = rested?.withHrv;
  const paired =
    shared &&
    shared.coverage.total === rested.coverage.total &&
    !shared.coverage.reasons.includes("incompleteRead")
      ? pairedRestedText(
          shared.byChange,
          shared.coverage.total,
          " the next morning",
        )
      : undefined;
  const total = hrv.coverage.total;
  if (!paired && Math.max(hrv.higher, hrv.lower, hrv.unchanged) * 2 <= total)
    return;
  const coverage = paired && shared ? shared.coverage : hrv.coverage;
  const body = recoveryText(
    group,
    paired ?? nextMorningHrv({ ...hrv, horizon: 1, total }),
    coverage.reasons.includes("estimated"),
  );
  const parts = text.split("\n\n");
  if (sections.some((s) => s.title === "Looking back")) {
    if (limited !== true) return;
    parts.splice(1);
  }
  parts.splice(
    sections[0]?.title === "Training" ? 2 : 1,
    0,
    "Recovery\n" + body,
  );
  const updated = parts.join("\n\n");
  const source = reportSources(
    facts,
    dates,
    reference,
    updated,
  )?.Recovery?.find((g) => g.metric === (paired ? "joint" : "hrv"));
  if (!source || new Set(source.days).size !== coverage.total) return;
  return { text: updated, source };
}
