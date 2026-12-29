import { localDay } from "../checkin/morning";
import { shiftDay } from "../health/dayNavigation";
import { reportSections } from "./reportSections";
import type { ReportContextV2 } from "./reportContextV2";

const labels = {
  training: "Rated workouts",
  ratedMatch: "Paired ratings on matched days",
  ratedOther: "Paired ratings on other days",
  heartMatch: "Workout HR on matched days",
  heartOther: "Workout HR on other days",
  recorded: "Workouts on matched days",
  reference: "Workouts on other days",
  sequence: "Workouts after the selected sport",
  otherSequence: "Workouts after other recorded sports",
  following: "Morning check-ins after training",
  contrast: "Rated workouts on mornings with both features",
  consecutive: "Consecutive workout days",
  isolated: "Workout days with no workout logged the day before",
  load: "HRV after comparable training loads",
  focus: "Mornings with the selected score",
  other: "Other rated mornings",
  hrv: "HRV",
  rested: "Feeling rested",
  soreness: "Soreness",
  energy: "Energy",
  motivation: "Motivation",
  joint: "HRV and feeling rested",
};
type Metric = keyof typeof labels;
export type SourceGroup = { metric: Metric; horizon?: 3 | 7; days: string[] };
export function sourceLabel(group: SourceGroup) {
  return (
    labels[group.metric] +
    (group.horizon ? " · " + group.horizon + " days later" : "")
  );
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
  later: readonly SourceGroup[] = [],
): ReportSources | undefined {
  const sources: ReportSources = {};
  const start = new Date(reference).setHours(0, 0, 0, 0);
  const { sections } = reportSections(text);
  const visible = sections.map((s) => s.title);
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
  const recovery = sections.find((s) => s.title === "Recovery");
  if (recovery) {
    const lines = recovery.body.split("\n");
    if (/^[37] days later · /.test(lines[0])) delete sources.Recovery;
    for (const group of later)
      if (
        group.horizon &&
        lines.some((l) => l.startsWith(group.horizon + " days later · "))
      )
        (sources.Recovery ??= []).push(group);
  }
  return sources.Training || sources.Recovery ? sources : undefined;
}

export function sourceRows(days: string[], horizon: 1 | 3 | 7 = 1) {
  const counts = new Map<string, number>();
  for (const day of days) counts.set(day, (counts.get(day) ?? 0) + 1);
  return [...counts]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, count]) => {
      const date = +new Date(day + "T00:00:00");
      return { day, count, date, next: shiftDay(date, horizon) };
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
      for (const { metric, days, horizon } of groups) {
        if (
          horizon !== undefined &&
          (section !== "Recovery" || (horizon !== 3 && horizon !== 7))
        )
          return;
        if (
          (metric === "load" && !horizon) ||
          ((metric === "consecutive" || metric === "isolated") &&
            horizon !== undefined) ||
          !Object.hasOwn(labels, metric) ||
          [
            "training",
            "ratedMatch",
            "ratedOther",
            "heartMatch",
            "heartOther",
            "focus",
            "other",
            "following",
            "contrast",
            "recorded",
            "reference",
            "sequence",
            "otherSequence",
          ].includes(metric) !==
            (section === "Training")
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
              localDay(new Date(shiftDay(+date, horizon ?? 1))) >= reference)
          )
            return;
        }
        (sources[section] ??= []).push({
          metric,
          days,
          ...(horizon && { horizon }),
        });
      }
    }
    return sources.Training || sources.Recovery ? sources : undefined;
  } catch {
    return;
  }
}
