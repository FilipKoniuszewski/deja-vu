import type { Observation } from "./patterns";
import type { Explain, RecentReport, SportCode } from "../history/reportChecks";
import { measuredTraining, type RatingRead } from "./measuredTraining";
import type { Index } from "../training/readTraining";
import {
  averageZoneLabel,
  minimumRatedDays,
  minimumRatedSessions,
  type workoutObservation,
} from "./trainingSummary";
import { localDay } from "../checkin/morning";
import { shiftDay } from "../health/dayNavigation";
import type { WorkoutSummaries } from "../health/workouts";
import { historyDays } from "./compare";
import type { Snapshot } from "./dailySnapshot";
import { reportSections } from "./reportSections";
import type { ReportSources, SourceGroup } from "./reportSources";
import { recentObservations, type Search } from "./yearHistory";

const sports = new Map<string, { name: string; code: SportCode }>([
  ["Cycling", { name: "rides", code: "cycling" }],
  ["Running", { name: "runs", code: "running" }],
  ["Swimming", { name: "swims", code: "swimming" }],
  [
    "Traditional strength training",
    { name: "strength sessions", code: "strength" },
  ],
]);
type Session = { id: string; date: number; seconds: number; activity: string };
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
function trainingPool(
  reference: number,
  matched: readonly { date: number }[],
  summaries: WorkoutSummaries,
  hint?: Search,
  explain?: Explain,
) {
  const first = shiftDay(reference, -historyDays);
  const matches = new Set(
    matched.map((m) => m.date).filter((d) => d >= first && d < reference),
  );
  const seen = new Set<string>();
  const sessions: Session[] = [];
  const incomplete = new Set<string>();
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
      ) {
        incomplete.add(w.activity);
        continue;
      }
      sessions.push({
        id: w.id,
        date,
        seconds: w.seconds,
        activity: w.activity,
      });
    }
  }
  const planned = hint?.sport && hint.sport !== "none" ? hint.sport : undefined;
  if (hint && !planned) {
    explain?.("sport");
    return;
  }
  const candidates = [...sports.keys()]
    .map((activity) => ({
      activity,
      count: [...matches].filter((date) => activities.get(date)?.has(activity))
        .length,
    }))
    .sort((a, b) => b.count - a.count);
  if (!planned && candidates[0].count === candidates[1].count) {
    explain?.("tie");
    return;
  }
  const activity = planned ?? candidates[0].activity;
  const sport = sports.get(activity);
  if (!sport) {
    explain?.("sport");
    return;
  }
  const coverage = incomplete.has(activity)
    ? " Only workouts with recorded duration of at least one minute are included."
    : "";
  const same = sessions.filter((w) => w.activity === activity);
  return {
    reference,
    matches,
    activity,
    ...sport,
    same,
    coverage,
    activities,
    planned,
    hint,
  };
}

export function recordedTraining(
  reference: number,
  matched: readonly { date: number }[],
  summaries: WorkoutSummaries,
  hint?: Search,
) {
  const pool = trainingPool(reference, matched, summaries, hint);
  return pool && durationComparison(pool);
}

function durationComparison(
  pool: NonNullable<ReturnType<typeof trainingPool>>,
  explain?: Explain,
) {
  const {
    reference,
    matches,
    name,
    same,
    coverage,
    activities,
    planned,
    hint,
  } = pool;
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
            " after days with only other sports recorded." +
            coverage,
          sources: [
            group("sequence", following),
            group("otherSequence", others),
          ],
        };
      explain?.("sequenceSmall");
    } else explain?.("sequenceSparse");
  } else if (previous && previous !== "none") explain?.("sequenceMissing");
  const selected = same.filter((s) => matches.has(s.date)),
    other = same.filter((s) => !matches.has(s.date));
  const days = distinct(selected);
  explain?.("days", days);
  explain?.("other", distinct(other));
  if (days < 3 || distinct(other) < 5) explain?.("short");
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
          " in the past year." +
          coverage,
        sources: [group("recorded", selected), group("reference", other)],
      };
    explain?.("close");
  }
  if (planned)
    return {
      body: body + " Median duration was " + minutes + " min." + coverage,
      sources: [group("recorded", selected)],
    };
}

function sportRatings(
  observation: NonNullable<ReturnType<typeof workoutObservation>>,
  hint: Search,
) {
  const name = sports.get(hint.sport)?.name;
  if (!name) return;
  const rows = observation.sessions.filter((s) => s.activity === hint.sport);
  const days = new Set(rows.map((s) => s.date)).size;
  if (rows.length < minimumRatedSessions || days < minimumRatedDays) return;
  const labels =
    hint.question === "difficulty"
      ? ["Easier than expected", "As expected", "Harder than expected"]
      : ["Satisfied", "Neutral", "Disappointed"];
  const key = hint.question === "difficulty" ? "difficulty" : "satisfaction";
  const counts = labels.flatMap((label) => {
    const n = rows.filter((s) => s.rating[key] === label).length;
    return n ? [{ n, label }] : [];
  });
  const sample =
    rows.length + " " + name + " with a " + averageZoneLabel(observation.name);
  const summary =
    counts.length === 1
      ? "You marked all " + sample + " “" + counts[0].label + "”"
      : "Of " +
        sample +
        ", you marked " +
        counts
          .map(
            ({ n, label }, i) =>
              (i === counts.length - 1 ? "and " : "") + n + " “" + label + "”",
          )
          .join(counts.length === 2 ? " " : ", ");
  return {
    body:
      summary +
      " across " +
      days +
      " days with similar mornings." +
      (rows.some((s) => s.estimated)
        ? " Some intensity levels were estimated."
        : ""),
    sources: [
      {
        metric: "training" as const,
        days: rows.map((r) => localDay(new Date(r.date))).sort(),
      },
    ],
  };
}

export async function withRecordedTraining(
  snapshot: {
    day: { date: number };
    result: { matches: readonly { date: number }[] };
    entry: Pick<Snapshot["entry"], "summaries" | "training">;
  },
  draft: Draft,
  limited: boolean,
  recent: readonly RecentReport[],
  hint?: Search,
  index?: Index | null,
  signal?: AbortSignal,
  explain?: Explain,
  readRating?: RatingRead,
): Promise<Draft> {
  const {
    entry: { summaries },
    result,
    day,
  } = snapshot;
  function keep(reason: Parameters<Explain>[0]) {
    explain?.(reason);
    return draft;
  }
  if (!summaries) return keep("input");
  if (!result?.matches?.length) return keep("matches");
  const { context, sections } = reportSections(draft.text);
  if (!limited && sections.some((s) => s.title === "Looking back"))
    return keep("legacy");
  const training = sections.find((s) => s.title === "Training");
  const past = recentObservations(recent);
  const specific =
    training && draft.sources?.Training?.some((s) => s.metric !== "training");
  const repeated = !!training && past.training(training.body);
  const observation = snapshot.entry.training?.observation;
  const ratings = observation?.sessions;
  const mixed =
    hint &&
    hint.sport !== "none" &&
    ratings?.some((w) => w.activity !== hint.sport);
  const direct =
    hint &&
    (hint.question === "difficulty" || hint.question === "satisfaction");
  function fallback() {
    if (!training) return keep("empty");
    if (specific || !mixed || !observation) return keep("kept");
    const includesSport = observation.sessions.some(
      (s) => s.activity === hint.sport,
    );
    // Keep a standalone report readable even if no rating answers the question.
    if (direct && !includesSport && sections.length > 1) {
      explain?.("offSport");
      return {
        ...draft,
        text: draft.text.replace("\n\nTraining\n" + training.body, ""),
        sources: draft.sources?.Recovery
          ? { Recovery: draft.sources.Recovery }
          : undefined,
      };
    }
    explain?.("kept");
    const scope = includesSport
      ? "These ratings cover multiple sports."
      : "None of these ratings cover the requested sport.";
    return {
      ...draft,
      text: draft.text.replace(
        "\n\nTraining\n" + training.body,
        "\n\nTraining\n" + scope + " " + training.body,
      ),
    };
  }
  let choice: Observation | undefined;
  if (direct) {
    if (specific) return keep("baseline");
    explain?.("direct");
    if (!observation) return keep("sparse");
    if (hint.sport === "none") return keep("sport");
    choice = sportRatings(observation, hint);
    explain?.(choice ? "ratings" : "sparse");
  } else {
    // A general note can use the same historical comparison as a morning
    // without a note. Do not infer a planned sport or a sequence.
    const historical = hint?.question === "experience" && hint.sport === "none";
    if (historical) explain?.("historical");
    const pool = trainingPool(
      day.date,
      result.matches,
      summaries,
      historical ? undefined : hint,
      explain,
    );
    if (!pool) return fallback();
    explain?.(pool.code);
    const duration = durationComparison(pool, explain);
    const sequence = duration?.sources[0].metric === "sequence";
    const measured =
      index && signal
        ? await measuredTraining(
            pool,
            index,
            signal,
            explain,
            readRating,
          ).catch(() => {
            explain?.("index");
            return undefined;
          })
        : undefined;
    if (!index || !signal) explain?.("index");
    if (signal?.aborted) return draft;

    // Evaluate both before choosing. A specific question or sequence is
    // stronger context than a generic match. Keep ratings as a fallback.
    const freshDuration = duration && !past.training(duration.body);
    const freshMeasurement = measured && !past.training(measured.body);
    const alternative =
      measured?.heartSpread &&
      past.hasTopic(`${pool.code}/spread`) &&
      !past.hasTopic(`${pool.code}/heartSpread`) &&
      !past.training(measured.heartSpread.body)
        ? measured.heartSpread
        : undefined;
    if (duration && !freshDuration) explain?.("repeat");
    if (measured && !freshMeasurement) explain?.("recent");
    if (specific && !repeated) return keep("baseline");
    if (
      freshDuration &&
      (sequence || (measured?.distribution && duration.sources.length === 2))
    ) {
      choice = duration;
    } else if (alternative) {
      choice = alternative;
    } else if (freshMeasurement) {
      choice = measured;
    } else if (freshDuration && duration) {
      const summary = duration.sources.length === 1;
      if (summary && training && !mixed && !repeated) return fallback();
      choice = duration;
    } else if (!training && (duration || measured)) {
      return {
        ...draft,
        skipped: [...new Set([...(draft.skipped ?? []), "training" as const])],
      };
    }

    if (!choice) return fallback();
    const selected =
      choice === measured || choice === alternative
        ? "measured"
        : sequence
          ? "sequence"
          : choice.sources.length === 1
            ? "summary"
            : "duration";
    // Ratings may describe a different intensity group or fewer sessions.
    // Keep their original denominator, wording and separate source dates.
    if (
      training &&
      !specific &&
      !repeated &&
      !mixed &&
      selected !== "sequence" &&
      !(choice === measured && measured.pairedRatings) &&
      ratings?.length &&
      ratings.every((r) => r.activity === pool.activity)
    ) {
      const rated = draft.sources?.Training?.find(
        (g) => g.metric === "training",
      );
      const hasRatingSources = rated?.days.length === ratings.length;
      const body = choice.body + "\nRatings · " + training.body;
      if (hasRatingSources && body.length <= 320) {
        choice = { body, sources: [...choice.sources, rated] };
        explain?.("combined");
      } else {
        const ratedDays = new Set(ratings.map((r) => r.date)).size;
        const comparedDays = Math.min(
          ...choice.sources.map((source) => new Set(source.days).size),
        );
        if (ratedDays > comparedDays) return keep("larger");
        if (
          ratedDays === comparedDays &&
          hasRatingSources &&
          choice === measured
        ) {
          const kind = measured.distribution ? "spread" : "output";
          if (past.hasTopic(`${pool.code}/${kind}`))
            return keep("freshRatings");
        }
      }
    }
    if (alternative && selected === "measured") explain?.("heartSpread");
    explain?.(selected);
  }
  if (!choice) return fallback();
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
