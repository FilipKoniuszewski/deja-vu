import { inComparisonGroup } from "../checkin/experience";
import { localDay } from "../checkin/morning";
import {
  averageZoneLabel,
  band,
  minimumRatedDays,
  minimumRatedSessions,
} from "./trainingSummary";
import { concerns, type Rated, type Search } from "./yearHistory";
import type { SourceGroup } from "./reportSources";

type Load = {
  id: string;
  start: number;
  end: number;
  activity: string;
  seconds?: number;
  mean?: number;
  estimated?: boolean;
};
function enough(group: Rated[]) {
  return (
    group.length >= minimumRatedSessions &&
    new Set(group.map((w) => w.date)).size >= minimumRatedDays
  );
}
export async function personalBaseline(
  rated: Rated[],
  hint: Search,
  load: (ids: Set<string>) => Promise<Load[]>,
) {
  const metric = hint.metric;
  if (!metric || (hint.sport === "none" && hint.question === "experience"))
    return;
  const target = (w: Rated) => inComparisonGroup(w.scores, metric);
  const candidates = rated.filter(
    (w) => hint.sport === "none" || w.activity === hint.sport,
  );
  if (
    !enough(candidates.filter(target)) ||
    !enough(candidates.filter((w) => !target(w)))
  )
    return;
  const records = new Map(
    (await load(new Set(candidates.map((w) => w.id)))).map((w) => [w.id, w]),
  );
  const groups = new Map<string, { focus: Rated[]; other: Rated[] }>();
  for (const w of candidates) {
    const record = records.get(w.id);
    if (
      !record ||
      record.activity !== w.activity ||
      record.start !== w.start ||
      record.end !== w.end ||
      record.estimated !== false ||
      !record.seconds ||
      !Number.isFinite(record.seconds) ||
      record.seconds <= 0
    )
      continue;
    const intensity = band(record.mean);
    if (intensity === "Unclassified") continue;
    const min = Math.floor(record.seconds / 1800) * 30;
    const label =
      w.activity.toLowerCase() +
      " (" +
      averageZoneLabel(intensity) +
      ", " +
      (min === 0 ? "under 30" : min + "–" + (min + 29)) +
      " min)";
    const group = groups.get(label) ?? { focus: [], other: [] };
    (target(w) ? group.focus : group.other).push(w);
    groups.set(label, group);
  }
  // Pick the best-supported comparison before looking at either distribution.
  const best = [...groups]
    .filter(([, g]) => enough(g.focus) && enough(g.other))
    .sort(
      ([a, x], [b, y]) =>
        Math.min(y.focus.length, y.other.length) -
          Math.min(x.focus.length, x.other.length) || a.localeCompare(b),
    )[0];
  if (!best) return;
  const [label, { focus, other }] = best;
  const satisfaction =
    hint.question === "satisfaction" ||
    (hint.question === "experience" && metric === "motivation");
  const count = (group: Rated[]) =>
    group.filter((w) =>
      satisfaction
        ? w.rating.satisfaction === "Satisfied"
        : w.rating.difficulty === "Harder than expected",
    ).length;
  // Equal proportions still answer a direct question but add no contrast
  // to a generic report.
  if (
    hint.question === "experience" &&
    count(focus) * other.length === count(other) * focus.length
  )
    return;
  const fraction = (group: Rated[]) => count(group) + " of " + group.length;
  const dates = (group: Rated[]) =>
    group.map((w) => localDay(new Date(w.date))).sort();
  const sources: SourceGroup[] = [
    { metric: "focus", days: dates(focus) },
    { metric: "other", days: dates(other) },
  ];
  const body =
    "Over the past year, for " +
    label +
    ", " +
    (satisfaction ? "you were satisfied with " : "you rated ") +
    fraction(focus) +
    " sessions" +
    (satisfaction ? "" : " harder than expected") +
    " on mornings with " +
    concerns[metric] +
    ", compared with " +
    fraction(other) +
    " on other rated mornings.";
  return { body, sources };
}
