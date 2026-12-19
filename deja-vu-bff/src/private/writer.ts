import type { Context } from "./context";

type Evidence = {
  section: "today" | "history";
  fact: string;
  note?: string;
  detail?: string;
};
type Sources = Map<string, Evidence>;

// Keep units, joint denominators and time windows attached to the values.
// Both models receive the same approved projection.
export function evidence(c: Context) {
  const sources: Sources = new Map();
  const r = c.reference;
  const today = (id: string, fact: string, note?: string) =>
    sources.set(id, { section: "today", fact, note });
  if (r.sleepMinutes != null) {
    const mins = Math.round(r.sleepMinutes);
    today(
      "sleep",
      Math.floor(mins / 60) + " h " + (mins % 60) + " min of sleep",
    );
  }
  if (r.hrvMs != null)
    today("hrv", "morning HRV of " + Math.round(r.hrvMs) + " ms");
  if (r.restingBpm != null)
    today(
      "resting",
      "resting heart rate of " + Math.round(r.restingBpm) + " bpm",
    );
  if (r.scoresOutOfFive)
    for (const [field, value] of Object.entries(r.scoresOutOfFive)) {
      today(
        field,
        (field === "rested" ? "feeling rested" : field) + " at " + value + "/5",
      );
    }
  if (r.note) today("currentNote", "your morning note", r.note);
  const later = c.laterCheckIn;
  if (later) {
    if (later.note)
      today(
        "later",
        "your later note at " + later.updatedLocalTime,
        later.note,
      );
    for (const [field, value] of Object.entries(later.scoresOutOfFive)) {
      today(
        "later." + field,
        "at " +
          later.updatedLocalTime +
          " you rated " +
          field +
          " " +
          value +
          "/5",
      );
    }
  }
  const week = r.previousSevenDays;
  if (week)
    today(
      "week",
      Math.round(week.points) +
        (week.estimated ? " estimated" : "") +
        " load points over the previous 7 days",
    );

  function past(id: string, fact: string, detail?: string, note?: string) {
    sources.set(id, { section: "history", fact, detail, note });
  }
  past(
    "matches",
    c.similarMornings === 1
      ? "1 similar morning"
      : c.similarMornings + " similar mornings",
  );
  const t = c.training;
  if (t) {
    const harder = t.difficulty["Harder than expected"];
    const sample =
      t.coverage.total +
      " rated " +
      t.intensity.toLowerCase() +
      " workouts across " +
      t.ratedDays +
      " days";
    const caveat = t.coverage.reasons.includes("estimated")
      ? " (intensity partly estimated)"
      : "";
    past(
      "difficulty",
      harder + " of " + sample + caveat + " felt harder than expected",
    );
    if (harder > 0)
      past(
        "overlap",
        t.harderAndSatisfied +
          " of " +
          harder +
          " harder-than-expected " +
          t.intensity.toLowerCase() +
          " workouts" +
          caveat +
          " were satisfying",
      );
  }
  const n = c.nextMorning;
  const group = {
    "All matched days": "matched days",
    "1 workout": "single-workout days",
    "2+ workouts": "multiple-workout days",
    "No workouts found": "days without recorded workouts",
    "Low load": "low-load days",
    "Typical load": "typical-load days",
    "High load": "high-load days",
  }[n.group];
  const heart = n.hrv;
  const rested = n.ratings.find((a) => a.metric === "rested");
  function outcome(
    id: string,
    k: number,
    s: { coverage: { total: number; reasons: string[] } },
    summary: string,
  ) {
    if (k)
      past(
        id,
        summary +
          " on " +
          k +
          " of " +
          s.coverage.total +
          " paired mornings after " +
          group +
          (s.coverage.reasons.includes("estimated") ? " (estimated load)" : ""),
      );
  }
  if (heart) {
    outcome("rise", heart.higher, heart, "HRV rose");
    outcome("fall", heart.lower, heart, "HRV fell");
    outcome("unchanged", heart.unchanged, heart, "HRV stayed unchanged");
  }
  if (rested?.withHrv) {
    const j = rested.withHrv;
    outcome(
      "riseLessRested",
      j.byChange.higher.worse,
      j,
      "HRV rose while you felt less rested",
    );
    outcome(
      "fallMoreRested",
      j.byChange.lower.better,
      j,
      "HRV fell while you felt more rested",
    );
  }
  for (const a of n.ratings) {
    const field =
      a.metric === "rested"
        ? "rested"
        : a.metric === "soreness"
          ? "sore"
          : a.metric === "energy"
            ? "energetic"
            : "motivated";
    const more = a.metric === "soreness" ? a.worse : a.better;
    const less = a.metric === "soreness" ? a.better : a.worse;
    outcome(a.metric + "More", more, a, "you felt more " + field);
    outcome(a.metric + "Less", less, a, "you felt less " + field);
    outcome(
      a.metric + "Same",
      a.same,
      a,
      "your " +
        (a.metric === "rested" ? "rested rating" : a.metric) +
        " stayed the same",
    );
  }
  for (const e of c.experiences) {
    for (const [role, entry] of [
      ["morning", e.morning],
      ["following morning", e.nextMorning],
    ] as const) {
      if (!entry) continue;
      const id = e.source + "." + entry.source;
      const description = "that " + role;
      if (entry.note)
        past(
          id,
          "your note from " + description,
          "Check-in " +
            entry.source +
            ". Ratings out of five: " +
            JSON.stringify(entry.scoresOutOfFive),
          entry.note,
        );
      else
        past(
          id,
          "energy at " + entry.scoresOutOfFive.energy + "/5 on " + description,
        );
    }
    for (const w of e.workouts) {
      const fact = "that " + w.activity.toLowerCase() + " session";
      const rating = w.difficulty
        ? " felt " +
          w.difficulty.toLowerCase() +
          " and you rated it " +
          w.satisfaction!.toLowerCase()
        : "";
      past(
        e.source + "." + w.source,
        w.note ? "your note about " + fact : fact + rating,
        rating || undefined,
        w.note,
      );
    }
  }
  const memory = c.recalled;
  if (memory) {
    const ratings = (scores: typeof memory.scores) =>
      Object.entries(scores)
        .map(([field, value]) => field + " " + value + "/5")
        .join(", ");
    const readings = [
      memory.sleepMinutes != null &&
        Math.round(memory.sleepMinutes) + " min sleep",
      memory.hrvMs != null && Math.round(memory.hrvMs) + " ms HRV",
      memory.restingBpm != null &&
        Math.round(memory.restingBpm) + " bpm resting heart rate",
    ].filter(Boolean);
    past(
      "memory",
      "One earlier morning recalled by note, separate from group counts. " +
        [ratings(memory.scores), ...readings].join(", "),
      undefined,
      memory.note,
    );
    memory.workouts.forEach((w, i) =>
      past(
        "memory.workout" + i,
        "On that recalled day you recorded " +
          w.activity +
          (w.difficulty
            ? " (" + w.difficulty + ", " + w.satisfaction + ")"
            : ""),
      ),
    );
    if (memory.nextScores)
      past(
        "memory.next",
        "Morning after that recalled day: " + ratings(memory.nextScores),
      );
  }
  return sources;
}
