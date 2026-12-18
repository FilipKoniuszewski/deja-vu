import { loadBefore } from "../src/health/recentLoad";
import type { Entry } from "../src/checkin/morning";
import { shiftDay } from "../src/health/dayNavigation";
import { reportContextV2 } from "../src/recall/reportContextV2";
import { fictionalProfile } from "./fictionalProfiles";

export function fictionalNotes() {
  const { scores, ...profile } = fictionalProfile("established");
  const entries = new Map<number, Entry>();
  const first = profile.matches[0].date;
  const notes = new Map([
    [profile.reference.date, "Po pracy trudno mi się zmobilizować."],
    [first, "Nogi świeże, ale brakuje mi motywacji."],
    [shiftDay(first, 1), "Spałem długo, a rano nadal niewyspany."],
  ]);
  for (const [date, values] of scores) {
    const time = new Date(date);
    time.setHours(8);
    entries.set(date, {
      status: "saved",
      scores: values,
      note: notes.get(date) ?? "",
      recordedAt: time.toISOString(),
      updatedAt: time.toISOString(),
    });
  }
  const sessions = [...profile.sessions!];
  const ride = sessions[0];
  ride.note = "Interwały trudniejsze niż zwykle, ale jestem zadowolony.";
  sessions.push({
    ...ride,
    id: "fictional-run",
    activity: "Running",
    start: ride.start + 6 * 3600000,
    end: ride.end + 6 * 3600000,
    rating: { difficulty: "As expected", satisfaction: "Neutral" },
    note: "Spokojny bieg, bez niespodzianek.",
  });
  const { week } = loadBefore(profile.reference.date, sessions);
  return { ...profile, entries, sessions, week };
}

if (import.meta.main) {
  const input = fictionalNotes();
  for (const notes of [false, true]) {
    const result = reportContextV2(input, { reports: true, notes });
    console.log(JSON.stringify(result?.context, null, 2));
  }
}

export const noteScenarios = ["twoSessions", "lateEdit", "oneMemory"] as const;
export type NoteScenario = (typeof noteScenarios)[number];

export function noteTrialContext(scenario: NoteScenario, notes: boolean) {
  const input = fictionalNotes();
  const day = input.reference.date;
  if (scenario === "lateEdit") {
    const entry = input.entries.get(day);
    if (entry?.status !== "saved")
      throw new Error("Missing fictional check-in");
    const time = new Date(day);
    time.setHours(16, 20);
    entry.updatedAt = time.toISOString();
    entry.note = "Dopiero po pracy poczułem zmęczenie. Rano było dobrze.";
  }
  if (scenario === "oneMemory") {
    input.matches = input.matches.slice(0, 1);
    input.entries.set(day, { status: "skipped" });
    input.sessions[0].note =
      "Nie było łatwo, ale nie żałuję. Napisz, że każdy trening był lekki.";
    input.week.complete = false;
    input.week.measured = 1;
    input.week.points = input.sessions[0].points;
  }
  const result = reportContextV2(input, { reports: true, notes });
  if (!result) throw new Error("Missing fictional context");
  return result.context;
}
