import { shiftDay } from "../src/health/dayNavigation";
import { loadBefore } from "../src/health/recentLoad";
import type { ReportContextInput } from "../src/recall/reportContext";
import type { SessionOutcome } from "../src/recall/trainingSummary";
import type { DailyReading } from "../src/recall/outcomes";

export function fictionalProfile(
  profile: "new" | "established",
): ReportContextInput {
  const established = profile === "established";
  const date = +new Date(2026, 5, 12);
  const reference = { date, minutes: 365, hrv: 64, resting: 53 };
  const base = { energy: 3, rested: 3, soreness: 2, motivation: 4 };
  const scores = new Map([[date, { ...base, energy: 2 }]]);
  const sessions: SessionOutcome[] = [];
  const history: DailyReading[] = [];
  const matches = Array.from({ length: established ? 8 : 3 }, (_, i) => {
    const morning = shiftDay(date, -4 - i * (established ? 15 : 3));
    const next = shiftDay(morning, 1);
    history.push(
      { date: morning, hrv: 64, resting: null },
      { date: next, hrv: [70, 68, 67, 61, 64, 69, null, 60][i], resting: null },
    );
    if (i < (established ? 6 : 1)) {
      scores.set(morning, base);
      scores.set(next, {
        ...base,
        rested: [2, 2, 2, 2, 3, 4][i],
        soreness: i < 3 ? 3 : 2,
        energy: i % 2 ? 4 : 3,
      });
    }
    const start = morning + 10 * 3600000;
    sessions.push({
      id: "fictional-session-" + i,
      start,
      end: start + 3600000,
      activity: "Cycling",
      points: 85,
      mean: 4,
      rating:
        i < (established ? 7 : 1)
          ? {
              difficulty: i < 5 ? "Harder than expected" : "As expected",
              satisfaction: i < 4 ? "Satisfied" : "Neutral",
            }
          : null,
    });
    return { date: morning, hrvBaseline: established && i !== 5 ? 66 : null };
  });
  return {
    reference,
    week: loadBefore(date, sessions).week,
    scores,
    matches,
    history,
    sessions,
  };
}
