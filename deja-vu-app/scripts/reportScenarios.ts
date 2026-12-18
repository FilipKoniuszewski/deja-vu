import { shiftDay } from "../src/health/dayNavigation";
import { baselineBefore, changePercent } from "../src/health/baseline";
import { loadBefore } from "../src/health/recentLoad";
import { reportContext } from "../src/recall/reportContext";
import { fictionalProfile } from "./fictionalProfiles";

export const scenarios = [
  "doubles",
  "highHrv",
  "shortSleep",
  "motivation",
  "missing",
  "mixed",
] as const;
export type Scenario = (typeof scenarios)[number];

export const scenarioInstructions = [
  "Write a natural English morning report for an endurance athlete. Use second person, two short paragraphs, at most 85 words. No headings or lists.",
  "Open with one useful contrast from the reference morning. Use plain words for scores. Convert sleep to hours and minutes. Use only explicit personal comparisons. Never dump a list of readings.",
  "Then give the number of similar mornings and what happened. Historical sessions belong only to matched days. Separate workouts from distinct days, especially on double days.",
  "Give difficulty counts among rated workouts. Preserve mixed results. Mention satisfaction alongside difficulty only with explicit overlap.",
  "For the next morning prefer a contrast between HRV and feeling rested if supported. Use the joint count over all shared pairs. Identify the workout group. Never tie recovery to specific ratings.",
  "Respect limits. State small samples and missing coverage naturally. Omit unsupported outcomes. No advice, predictions, causal claims or guesses about matching.",
].join(" ");

export function scenarioData(name: Scenario) {
  const input = fictionalProfile("established");
  const { reference, history } = input;
  const scores = new Map(input.scores);
  const sessions = [...input.sessions!];
  const today = scores.get(reference.date)!;
  const comparisons: Record<string, number> = {};
  if (name === "doubles") {
    for (const s of sessions.slice(0, 6)) {
      sessions.push({
        ...s,
        id: s.id + "-second",
        start: s.start + 6 * 3600000,
        end: s.end + 6 * 3600000,
        rating: { difficulty: "As expected", satisfaction: "Neutral" },
      });
    }
  } else if (name === "highHrv") {
    reference.hrv = 88;
    scores.set(reference.date, {
      ...today,
      rested: 1,
      energy: 1,
      motivation: 2,
    });
    const prior = Array.from({ length: 28 }, (_, i) => {
      const date = shiftDay(reference.date, i - 28);
      return {
        hrv: history.find((h) => h.date === date)?.hrv ?? 64,
        resting: null,
        partial: false,
      };
    });
    comparisons.hrvVsPrevious28DayAveragePercent = changePercent(
      reference.hrv,
      baselineBefore(prior, prior.length).hrv,
    )!;
  } else if (name === "shortSleep") {
    reference.minutes = 275;
    for (const days of [1, 2, 3]) {
      const start = shiftDay(reference.date, -days) + 10 * 3600000;
      sessions.push({
        id: "extra-" + days,
        start,
        end: start + 3600000,
        activity: "Running",
        mean: 4,
        points: 100,
        rating: null,
      });
    }
    comparisons.consecutiveDaysWithHardWorkoutsImmediatelyBeforeToday = 3;
  } else if (name === "motivation") {
    scores.set(reference.date, { ...today, motivation: 5, energy: 1 });
    input.history = history.map((h, i) => (i === 13 ? { ...h, hrv: 64 } : h));
    // The HRV and check-in groups each qualify, but share only two pairs.
    input.history = input.history.filter((_, i) => i % 2 === 0 || i >= 9);
  } else if (name === "missing") {
    scores.clear();
    for (const s of sessions) s.rating = null;
    // Keep only three next-day readings out of eight possible comparisons.
    input.history = history.filter((_, i) => i % 2 === 0 || i < 6);
    sessions[0].points = null;
  } else if (name === "mixed") {
    for (const { date } of input.matches) {
      const next = shiftDay(date, 1);
      const score = scores.get(next);
      if (score) scores.set(next, { ...score, rested: 3 });
    }
    sessions.forEach((s, i) => {
      s.rating =
        i % 2 === 0
          ? { difficulty: "Harder than expected", satisfaction: "Disappointed" }
          : { difficulty: "Easier than expected", satisfaction: "Satisfied" };
    });
  }
  const week = loadBefore(reference.date, sessions).week;
  const { context } = reportContext({ ...input, sessions, scores, week });
  return { context, ...comparisons };
}

export function scenarioRequest(name: Scenario) {
  return {
    instructions: scenarioInstructions,
    input: JSON.stringify(scenarioData(name)),
  };
}
