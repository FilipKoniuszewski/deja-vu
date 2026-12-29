import type { RecentReport } from "../history/reportChecks";
import { completeExperience, inComparisonGroup } from "../checkin/experience";
import {
  eligibleMorning,
  fields,
  localDay,
  type Scores,
} from "../checkin/morning";
import { readFeedback, readMorning } from "../checkin/store";
import { difficulties } from "../checkin/workout";
import { shiftDay } from "../health/dayNavigation";
import type { WorkoutSummaries } from "../health/workouts";
import { historyDays } from "./compare";
import { familiarDay, memoryDate, reportSections } from "./reportSections";
import { savedRating } from "./trainingSummary";

const sports = [
  "Running",
  "Swimming",
  "Cycling",
  "Traditional strength training",
];
const questions = [
  "experience",
  "difficulty",
  "satisfaction",
  "loadHrv3",
  "loadHrv7",
];
const words = (note: string) =>
  new Set(note.toLowerCase().match(/[a-ząćęłńóśźż]+/g));

// Report shared subjects only. Even opposite statements can mention the same
// subject. Never infer intent, pain or a skipped session from a keyword.
const topics: [string, RegExp][] = [
  ["shoulders", /^(shoulders?|bark(i|ów|ach|ami|u|iem)?)$/],
  ["legs", /^(legs?|nog(i|ach|ami|ę|a)|nóg)$/],
  ["knees", /^(knees?|kolan(a|o|em|ie|ach|ami)?)$/],
  ["cycling", /^(cycling|bike|rower(em|u|ze|owy|owa)?|trenażer(a|ze)?)$/],
  ["running", /^(running|runs|biegan(ie|ia|iu)|biegać|bieg(u|iem)?)$/],
  ["swimming", /^(swimming|swim|basen(ie|u)?|pływa(ć|nie|nia|niu))$/],
  ["motivation", /^(motivation|motywacj(a|i|ę|ą))$/],
  ["energy", /^(energy|energi(a|i|ę|ą))$/],
  ["sleep", /^(sleep|snem|śnie|spanie|spania)$/],
  ["stress", /^(stress|stres(u|em|ie)?)$/],
];
function sharedTopics(terms: string[], tokens: Set<string>) {
  return topics
    .filter(
      ([, pattern]) =>
        terms.some((t) => pattern.test(t)) &&
        [...tokens].some((t) => pattern.test(t)),
    )
    .map(([label]) => label);
}
type Metric = keyof Scores;
export type Search = {
  sport: string;
  previous: string;
  metric: Metric | undefined;
  question: string;
  terms: string[];
};
export function searchHints(
  raw: unknown,
  note: string,
  today: Scores,
): Search | undefined {
  if (!raw || typeof raw !== "object" || !note.trim()) return;
  const { sport, previous, metric, question, terms } = raw as Record<
    string,
    unknown
  >;
  if (
    typeof sport !== "string" ||
    typeof previous !== "string" ||
    typeof question !== "string" ||
    !questions.includes(question) ||
    ![sport, previous].every((s) => s === "none" || sports.includes(s)) ||
    !Array.isArray(terms) ||
    terms.length > 3
  )
    return;
  const tokens = words(note);
  const grounded = [
    ...new Set<string>(
      terms.filter(
        (t) =>
          typeof t === "string" &&
          t.length >= 4 &&
          t.length <= 40 &&
          tokens.has(t),
      ),
    ),
  ];
  // The writer only returns three words. Recover concrete subjects from
  // the existing local note, never a plan, diagnosis or implied symptom.
  for (const [label, pattern] of topics) {
    if (!["shoulders", "legs", "knees", "stress"].includes(label)) continue;
    const token = [...tokens].find((word) => pattern.test(word));
    if (token && !grounded.includes(token)) grounded.push(token);
  }
  const key = fields.find(
    ([k]) => metric === k && inComparisonGroup(today, k),
  )?.[0];
  return { sport, previous, question, metric: key, terms: grounded };
}
export const concerns = {
  energy: "low energy",
  motivation: "low motivation",
  rested: "a low score for feeling rested",
  soreness: "high soreness",
};
export type Rated = {
  id: string;
  date: number;
  start: number;
  end: number;
  activity: string;
  scores: Scores;
  topics?: string[];
  rating: NonNullable<ReturnType<typeof savedRating>>;
};
type Memory = { date: number; rank: number; body: string; shared?: string[] };
// The first save dates a following check-in. The last edit dates its scores.
type CheckIns = Map<number, { scores: Scores; at: number; updatedAt: number }>;
export type Year = {
  mornings?: CheckIns;
  rated: Rated[];
  memories: Memory[];
  previousConfirmed: boolean;
  afterSport: {
    date: number;
    scores: Scores;
    shared: string[];
    noted: boolean;
  }[];
};

// Reuse the eligible calendar days already scanned by Daily, before its top-20 cut.
export async function readYear(
  reference: number,
  summaries: WorkoutSummaries,
  days: ReadonlySet<number>,
  hint: Search,
  signal: AbortSignal,
  reads = { readMorning, readFeedback },
): Promise<Year> {
  const rated: Rated[] = [],
    memories: Memory[] = [];
  const mornings: CheckIns = new Map();
  const afterSport: Year["afterSport"] = [];
  const first = shiftDay(reference, -historyDays);
  const seen = new Set<string>();
  const sessions: WorkoutSummaries = new Map();
  for (const [date, group] of summaries) {
    if (date < first || date >= reference) continue;
    sessions.set(
      date,
      group.filter((w) => {
        if (
          seen.has(w.id) ||
          !(
            w.start >= date &&
            w.start < shiftDay(date, 1) &&
            w.start < w.end &&
            w.end <= reference
          )
        )
          return false;
        seen.add(w.id);
        return true;
      }),
    );
  }
  const dates = new Set([...days, ...sessions.keys()]);
  const work: Promise<void>[] = [];
  for (const date of dates) {
    if (signal.aborted) break;
    if (date < first || date >= reference) continue;
    const previous = sessions
      .get(shiftDay(date, -1))
      ?.some((w) => hint.previous !== "none" && w.activity === hint.previous);
    const workouts = sessions.get(date) ?? [];
    const planned = workouts.filter(
      (w) => hint.sport !== "none" && w.activity === hint.sport,
    );
    if (!days.has(date) && !(previous && planned.length)) continue;
    work.push(
      (async () => {
        const entry = days.has(date)
          ? await reads.readMorning(localDay(new Date(date)))
          : null;
        if (signal.aborted) return;
        const morning = eligibleMorning(entry, date, reference - 1)
          ? entry
          : null;

        if (morning)
          mornings.set(date, {
            scores: morning.scores,
            at: Date.parse(morning.recordedAt),
            updatedAt: Date.parse(morning.updatedAt),
          });
        const matches =
          morning &&
          hint.metric &&
          inComparisonGroup(morning.scores, hint.metric);
        const tokens = words(morning?.note ?? "");
        const shared = sharedTopics(hint.terms, tokens);
        if (previous && morning)
          afterSport.push({
            date,
            scores: morning.scores,
            shared,
            noted: !!morning.note.trim(),
          });
        const distinct = shared.filter(
          (label) =>
            (!planned.length || label !== hint.sport.toLowerCase()) &&
            (!previous || label !== hint.previous.toLowerCase()) &&
            (!matches || label !== hint.metric),
        );
        const rank =
          Number(!!previous) +
          Number(!!planned.length) +
          Number(!!matches) +
          distinct.length;
        // A sport or a score alone cannot explain why this day matters.
        if (rank >= 2) {
          const facts: string[] = [];
          if (previous)
            facts.push(
              "You logged " + hint.previous.toLowerCase() + " the day before.",
            );
          if (matches && hint.metric)
            facts.push("Both mornings had " + concerns[hint.metric] + ".");
          if (shared.length)
            facts.push(
              "Both morning notes mention " +
                shared.slice(0, 2).join(" and ") +
                ".",
            );
          if (planned.length)
            facts.push("You logged " + hint.sport.toLowerCase() + " that day.");
          memories.push({ date, rank, body: facts.join(" "), shared });
        }
        if (!morning || (!hint.metric && rank < 2)) return;
        if (hint.sport === "none" && hint.question === "experience" && rank < 2)
          return;
        for (const w of hint.sport === "none" ? workouts : planned) {
          if (signal.aborted) return;
          if (
            !sports.includes(w.activity) ||
            !eligibleMorning(morning, date, w.start - 1)
          )
            continue;
          const feedback = await reads.readFeedback(w.id);
          const scores = completeExperience(
            morning,
            date,
            w,
            feedback,
            reference - 1,
          );
          const rating = savedRating(feedback);
          if (scores && rating)
            rated.push({
              ...w,
              date,
              scores,
              rating,
              topics:
                feedback?.status === "saved"
                  ? sharedTopics(hint.terms, words(feedback.note ?? ""))
                  : [],
            });
        }
      })(),
    );
    if (work.length === 8) await Promise.all(work.splice(0));
  }
  await Promise.all(work);
  const previousConfirmed =
    hint.previous !== "none" &&
    !!sessions
      .get(shiftDay(reference, -1))
      ?.some((w) => w.activity === hint.previous);
  return { mornings, rated, memories, afterSport, previousConfirmed };
}

const normalizedObservation = (body: string) =>
  body
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!?]+$/, "");

export function recentObservations(recent: readonly RecentReport[]) {
  const dates = new Set<number>();
  const memories = new Set<string>();
  const training = new Set<string>();
  const recovery = new Set<string>();
  for (const { text } of recent) {
    for (const section of reportSections(text).sections) {
      const key = normalizedObservation(section.body);
      if (section.title === "Recovery") recovery.add(key);
      if (section.title === "Training") {
        training.add(key);
        for (const line of section.body.split("\n"))
          training.add(normalizedObservation(line.replace(/^Ratings · /, "")));
      }
      if (section.title !== "Something familiar") continue;
      const date = familiarDay(section.detail);
      if (date !== undefined) dates.add(date);
      // Trends compare the full section. Selection only has its opening text.
      memories.add(key);
      memories.add(
        key.split(
          /\. your post-workout note for |\. you rated (?:the|one|\d+) /,
        )[0],
      );
    }
  }
  return {
    repeated: (date: number, body: string) =>
      dates.has(date) || memories.has(normalizedObservation(body)),
    recovery: (body: string) => recovery.has(normalizedObservation(body)),
    training: (body: string) => training.has(normalizedObservation(body)),
    hasTopic: (topic: NonNullable<RecentReport["topic"]>) =>
      recent.some((r) => r.topic === topic),
  };
}

export function yearMemory(
  memories: Memory[],
  recent: readonly RecentReport[],
  rated: Rated[] = [],
  yesterday?: { date: number; text: string; savedAt: number },
  mornings?: CheckIns,
) {
  const { repeated } = recentObservations(recent);
  const rank = memories.reduce((highest, m) => Math.max(highest, m.rank), 0);
  // Do not lower the evidence threshold to fill a slot.
  const best = memories
    .filter((m) => m.rank === rank && !repeated(m.date, m.body))
    .sort((a, b) => b.date - a.date)[0];
  if (!best) return;
  // No rating, later edit or workout note can influence the choice of day.
  const sessions = rated.filter((w) => w.date === best.date);
  let body = best.body;
  if (sessions.length === 1) {
    const w = sessions[0];
    const topic = w.topics?.[0];
    if (topic)
      body +=
        " Your post-workout note for " +
        w.activity.toLowerCase() +
        " also mentioned " +
        topic +
        ".";
    const priorWords = words(
      yesterday ? reportSections(yesterday.text).context : "",
    );
    const priorTopics = sharedTopics([...priorWords], priorWords);
    const linked =
      yesterday &&
      best.date === yesterday.date &&
      yesterday.savedAt >= best.date &&
      yesterday.savedAt < w.start &&
      best.shared?.some((label) => priorTopics.includes(label));
    body +=
      " You rated one " +
      w.activity.toLowerCase() +
      " session" +
      (linked ? " after yesterday’s report" : "") +
      " “" +
      w.rating.difficulty +
      "” and “" +
      w.rating.satisfaction +
      "”.";
  } else if (sessions.length > 1) {
    const activity = sessions[0].activity;
    const sport = sessions.every((w) => w.activity === activity)
      ? activity.toLowerCase() + " "
      : "";
    const counts = difficulties.flatMap((label) => {
      const count = sessions.filter(
        (w) => w.rating.difficulty === label,
      ).length;
      return count ? [count + " " + label.toLowerCase()] : [];
    });
    body += ` You rated ${sessions.length} ${sport}sessions (${counts.join(", ")}).`;
  }
  const next = mornings?.get(shiftDay(best.date, 1));
  if (next && sessions.length && sessions.every((w) => next.at > w.end))
    body += ` The next morning you rated energy ${next.scores.energy}/5 and feeling rested ${next.scores.rested}/5.`;
  return (
    "Something familiar\n" +
    memoryDate.format(best.date) +
    " · One experience\n" +
    body
  );
}
