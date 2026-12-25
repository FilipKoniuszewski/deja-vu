import { localDay } from "../checkin/morning";
import { shiftDay } from "../health/dayNavigation";
import type { WorkoutSummaries } from "../health/workouts";
import { historyDays } from "./compare";
import type { Snapshot } from "./dailySnapshot";
import { reportSections } from "./reportSections";
import type { ReportSources, SourceGroup } from "./reportSources";
import { recentObservations, type Search } from "./yearHistory";

const sports = new Map([
  ["Cycling", "rides"],
  ["Running", "runs"],
  ["Swimming", "swims"],
  ["Traditional strength training", "strength sessions"],
]);
type Session = { date: number; seconds: number; activity: string };
type Draft = {
  text: string;
  sources?: ReportSources;
  skipped?: ("training" | "recovery" | "familiar")[];
};
function median(rows: Session[]) {
  const times = rows.map((r) => r.seconds).sort((a, b) => a - b);
  const i = Math.floor(times.length / 2);
  return Math.round(
    (times[i] + times[Math.floor((times.length - 1) / 2)]) / 120,
  );
}
const distinct = (rows: Session[]) => new Set(rows.map((r) => r.date)).size;
function group(metric: SourceGroup["metric"], rows: Session[]): SourceGroup {
  return { metric, days: rows.map((r) => localDay(new Date(r.date))).sort() };
}

// Separate the selected sport from all other activities. Never use session
// duration, feedback or later outcomes to choose the sport or the group.
export function recordedTraining(
  reference: number,
  matched: readonly { date: number }[],
  summaries: WorkoutSummaries,
  hint?: Search,
) {
  const first = shiftDay(reference, -historyDays);
  const matches = new Set(
    matched.map((m) => m.date).filter((d) => d >= first && d < reference),
  );
  const seen = new Set<string>();
  const sessions: Session[] = [];
  const activities = new Map<number, Set<string>>();
  for (const [date, workouts] of summaries) {
    if (date < first || date >= reference) continue;
    for (const w of workouts) {
      if (
        seen.has(w.id) ||
        !(
          w.start >= date &&
          w.start < shiftDay(date, 1) &&
          w.start < w.end &&
          w.end <= reference
        )
      )
        continue;
      seen.add(w.id);
      const labels = activities.get(date) ?? new Set<string>();
      labels.add(w.activity);
      activities.set(date, labels);
      if (
        !w.seconds ||
        !Number.isFinite(w.seconds) ||
        w.seconds < 60 ||
        w.seconds * 1000 > w.end - w.start + 1000 ||
        !sports.has(w.activity)
      )
        continue;
      sessions.push({ date, seconds: w.seconds, activity: w.activity });
    }
  }
  const planned = hint?.sport && hint.sport !== "none" ? hint.sport : undefined;
  if (hint && !planned) return;
  const candidates = [...sports.keys()]
    .map((activity) => ({
      activity,
      count: distinct(
        sessions.filter((s) => s.activity === activity && matches.has(s.date)),
      ),
    }))
    .sort((a, b) => b.count - a.count);
  if (!planned && candidates[0].count === candidates[1].count) return;
  const activity = planned ?? candidates[0].activity;
  const name = sports.get(activity);
  if (!name) return;
  const same = sessions.filter((w) => w.activity === activity);
  const previous = hint?.previous;
  if (
    previous &&
    previous !== "none" &&
    activities.get(shiftDay(reference, -1))?.has(previous)
  ) {
    const following = same.filter((s) =>
      activities.get(shiftDay(s.date, -1))?.has(previous),
    );
    const others = same.filter((s) => {
      const before = activities.get(shiftDay(s.date, -1));
      return before && !before.has(previous);
    });
    if (distinct(following) >= 3 && distinct(others) >= 5) {
      const a = median(following),
        b = median(others);
      if (Math.abs(a - b) >= Math.max(5, b * 0.1))
        return {
          body:
            "Over the past year, your " +
            following.length +
            " " +
            name +
            " the day after " +
            previous.toLowerCase() +
            " lasted a median of " +
            a +
            " min, compared with " +
            b +
            " min for " +
            others.length +
            " " +
            name +
            " after days with only other sports recorded.",
          sources: [
            group("sequence", following),
            group("otherSequence", others),
          ],
        };
    }
  }
  const selected = same.filter((s) => matches.has(s.date)),
    other = same.filter((s) => !matches.has(s.date));
  const days = distinct(selected);
  if (days < 3) return;
  const minutes = median(selected);
  const body =
    "On " +
    days +
    " of " +
    matches.size +
    " days with similar mornings, you logged " +
    selected.length +
    " " +
    name +
    ".";
  if (distinct(other) >= 5) {
    const usual = median(other);
    if (Math.abs(minutes - usual) >= Math.max(5, usual * 0.1))
      return {
        body:
          body +
          " Median duration was " +
          minutes +
          " min versus " +
          usual +
          " min for your " +
          other.length +
          " other " +
          name +
          " in the past year.",
        sources: [group("recorded", selected), group("reference", other)],
      };
  }
  if (planned)
    return {
      body: body + " Median duration was " + minutes + " min.",
      sources: [group("recorded", selected)],
    };
}

export function withRecordedTraining(
  snapshot: Snapshot,
  draft: Draft,
  limited: boolean,
  recent: string[],
  hint?: Search,
): Draft {
  const {
    entry: { summaries },
    result,
    day,
  } = snapshot;
  if (
    !summaries ||
    !result?.matches?.length ||
    (hint && hint.question !== "experience")
  )
    return draft;
  const { context, sections } = reportSections(draft.text);
  if (!limited && sections.some((s) => s.title === "Looking back"))
    return draft;
  const training = sections.find((s) => s.title === "Training");
  const past = recentObservations(recent);
  if (training) {
    // Preserve a specific local comparison and a useful response to the note.
    if (draft.sources?.Training?.some((s) => s.metric !== "training"))
      return draft;
    const ratings = snapshot.entry.training?.observation?.sessions;
    const mixed =
      hint &&
      hint.sport !== "none" &&
      ratings?.some((w) => w.activity !== hint.sport);
    const zeroDifficulty =
      ratings?.length &&
      ratings.every((w) => w.rating.difficulty !== "Harder than expected") &&
      /felt (as|easier than) expected/.test(training.body);
    if (!mixed && !past.training(training.body) && !zeroDifficulty)
      return draft;
  }
  const choice = recordedTraining(day.date, result.matches, summaries, hint);
  if (!choice) return draft;
  if (past.training(choice.body))
    return training
      ? draft
      : {
          ...draft,
          skipped: [
            ...new Set([...(draft.skipped ?? []), "training" as const]),
          ],
        };
  const rest = limited
    ? []
    : draft.text
        .split("\n\n")
        .slice(1)
        .filter((p) => !p.startsWith("Training\n"));
  return {
    ...draft,
    text: [context, "Training\n" + choice.body, ...rest].join("\n\n"),
    sources: { ...draft.sources, Training: choice.sources },
    skipped: draft.skipped?.filter((k) => k !== "training"),
  };
}
