import { localDay } from "../checkin/morning";
import { shiftDay } from "../health/dayNavigation";
import { reportSections } from "./reportSections";
import type { ReportContextV2 } from "./reportContextV2";

const labels = {
  training: "Rated workouts",
  hrv: "HRV",
  rested: "Feeling rested",
  soreness: "Soreness",
  energy: "Energy",
  motivation: "Motivation",
  joint: "HRV and feeling rested",
};
type Metric = keyof typeof labels;
export type SourceGroup = { metric: Metric; days: string[] };
export function sourceLabel(group: SourceGroup) {
  return labels[group.metric];
}
export type ReportSources = Partial<
  Record<"Training" | "Recovery", SourceGroup[]>
>;

// Freeze the dates behind the report before the ranking or feedback can change.
// A repeated training date represents another rated workout in that group.
export function reportSources(
  facts: ReportContextV2,
  dates: ReadonlyMap<string, number>,
  reference: number,
  text: string,
): ReportSources | undefined {
  const sources: ReportSources = {};
  const start = new Date(reference).setHours(0, 0, 0, 0);
  const visible = reportSections(text).sections.map((s) => s.title);
  function add(metric: Metric, ids?: readonly string[]) {
    const section = metric === "training" ? "Training" : "Recovery";
    if (!ids?.length || !visible.includes(section)) return;
    const days: string[] = [];
    for (const id of ids) {
      const date = dates.get(id);
      if (
        date === undefined ||
        !Number.isFinite(date) ||
        date !== new Date(date).setHours(0, 0, 0, 0) ||
        date >= start
      )
        return;
      if (section === "Recovery" && shiftDay(date, 1) >= start) return;
      days.push(localDay(new Date(date)));
    }
    (sources[section] ??= []).push({ metric, days });
  }
  add("training", facts.training?.sources);
  add("hrv", facts.nextMorning.hrv?.sources);
  for (const rating of facts.nextMorning.ratings) {
    add(rating.metric, rating.sources);
    if (rating.metric === "rested") add("joint", rating.withHrv?.sources);
  }
  return sources.Training || sources.Recovery ? sources : undefined;
}

export function sourceRows(days: string[]) {
  const counts = new Map<string, number>();
  for (const day of days) counts.set(day, (counts.get(day) ?? 0) + 1);
  return [...counts]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, count]) => {
      const date = +new Date(day + "T00:00:00");
      return { day, count, date, next: shiftDay(date, 1) };
    });
}

// A missing or unreadable date index must never hide the report itself.
export function readSources(
  raw: string | null,
  reference: string,
): ReportSources | undefined {
  if (!raw) return;
  try {
    const value = JSON.parse(raw);
    const sources: ReportSources = {};
    for (const section of ["Training", "Recovery"] as const) {
      const groups = value[section];
      if (!groups) continue;
      if (!Array.isArray(groups)) return;
      for (const { metric, days } of groups) {
        if (
          !Object.hasOwn(labels, metric) ||
          (metric === "training") !== (section === "Training")
        )
          return;
        if (!Array.isArray(days) || !days.length) return;
        for (const day of days) {
          if (
            typeof day !== "string" ||
            !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
            day >= reference
          )
            return;
          const date = new Date(day + "T00:00:00");
          if (
            localDay(date) !== day ||
            (section === "Recovery" &&
              localDay(new Date(shiftDay(+date, 1))) >= reference)
          )
            return;
        }
        (sources[section] ??= []).push({ metric, days });
      }
    }
    return sources.Training || sources.Recovery ? sources : undefined;
  } catch {
    return;
  }
}
