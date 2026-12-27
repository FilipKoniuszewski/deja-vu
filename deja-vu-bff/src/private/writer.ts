import type { Context } from "./context";

type Evidence = {
  observation?: Pick<
    NonNullable<Context["followUps"]>[number]["observations"][number],
    "higher" | "lower" | "unchanged"
  >;
  section:
    | "context"
    | "training"
    | "recovery"
    | "day3"
    | "day7"
    | "familiar"
    | "background";
  candidate?: string;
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
    sources.set(id, { section: "context", fact, note });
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

  function past(
    section: Evidence["section"],
    id: string,
    fact: string,
    detail?: string,
    note?: string,
  ) {
    sources.set(id, {
      section,
      fact,
      detail,
      note,
      ...(section === "familiar" &&
        c.localMemories &&
        c.recalled && { candidate: "memory" }),
    });
  }
  past(
    "background",
    "matches",
    c.similarMornings === 1
      ? "1 similar morning"
      : c.similarMornings + " similar mornings",
  );
  const t = c.training;
  if (t) {
    const harder = t.difficulty["Harder than expected"];
    // The band comes from the time-weighted zone mean. It says nothing
    // about workout structure, purpose, or perceived difficulty.
    const zone = { Easy: "low", Moderate: "moderate", Hard: "high" }[
      t.intensity
    ];
    const sample =
      t.coverage.total + " rated workouts with a " + zone + " average HR zone";
    const caveat = t.coverage.reasons.includes("estimated")
      ? " (partly estimated)"
      : "";
    const days = "Across " + t.ratedDays + " similar mornings, ";
    const satisfactionAmongHarder =
      harder >= 2
        ? `, and you were satisfied with ${t.harderAndSatisfied} of those ${harder}`
        : "";
    past(
      "training",
      "difficulty",
      `${days}${harder} of ${sample}${caveat} felt harder than expected${satisfactionAmongHarder}.`,
    );
    past(
      "training",
      "satisfaction",
      days +
        "you were satisfied with " +
        t.satisfaction.Satisfied +
        " of " +
        sample +
        caveat +
        ".",
    );
    if (harder > 0)
      past(
        "training",
        "overlap",
        t.harderAndSatisfied +
          " of " +
          harder +
          " workouts rated harder than expected in the same HR zone group" +
          caveat +
          " were satisfying.",
      );
  }
  const n = c.nextMorning;
  const groups = {
    "All matched days": "matched days",
    "1 workout": "single-workout days",
    "2+ workouts": "multiple-workout days",
    "No workouts found": "days without recorded workouts",
    "Low load": "low-load days",
    "Typical load": "typical-load days",
    "High load": "high-load days",
  };
  const group = groups[n.group];
  for (const f of c.followUps ?? []) {
    const section = f.horizon === 3 ? "day3" : "day7";
    for (const o of f.observations) {
      const total = o.higher + o.lower + o.unchanged;
      const metric = {
        hrv: "HRV",
        energy: "energy",
        soreness: "soreness",
        motivation: "motivation",
        rested: "feeling rested",
      }[o.metric];
      const counts = [
        o.higher + " of " + total + " higher",
        o.lower + " of " + total + " lower",
        o.unchanged + " of " + total + " unchanged",
      ];
      sources.set(section + "." + o.metric, {
        section,
        observation: {
          higher: o.higher,
          lower: o.lower,
          unchanged: o.unchanged,
        },
        fact:
          metric +
          " " +
          f.horizon +
          " days later compared with the matched morning, " +
          groups[f.group] +
          (o.estimated ? " (estimated load)" : "") +
          ". " +
          total +
          " paired dates among " +
          f.possible +
          " eligible days: " +
          counts.join(", "),
      });
    }
  }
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
        "recovery",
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
    // Match Daily's pairedRestedText. A minority exception should not be
    // the only joint observation available to the writer.
    const changes = {
      higher: "rose",
      unchanged: "was unchanged",
      lower: "fell",
    };
    const feelings = { better: "more", same: "just as", worse: "less" };
    const combinations = [];
    for (const direction of ["higher", "unchanged", "lower"] as const) {
      for (const rating of ["better", "same", "worse"] as const) {
        const count = j.byChange[direction][rating];
        if (count * 2 >= j.coverage.total) {
          const text = `HRV ${changes[direction]} and you felt ${feelings[rating]} rested`;
          combinations.push({ count, text });
        }
      }
    }
    if (combinations.length === 1) {
      const { count, text } = combinations[0];
      outcome("hrvRested", count, j, text);
    }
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
  // Sparse V2 snapshots may have just an individual experience. Keep its
  // check-ins and sessions together and never combine them with a recall.
  const single =
    !c.localMemories && !c.recalled && !t && !n.hrv && !n.ratings.length
      ? c.experiences[0]
      : undefined;
  for (const e of c.experiences) {
    const section = e === single ? "familiar" : "background";
    for (const [role, entry] of [
      ["morning", e.morning],
      ["following morning", e.nextMorning],
    ] as const) {
      if (!entry) continue;
      const id = e.source + "." + entry.source;
      const description = "that " + role;
      if (entry.note)
        past(
          section,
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
          section,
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
        section,
        e.source + "." + w.source,
        w.note ? "your note about " + fact : fact + rating,
        rating || undefined,
        w.note,
      );
    }
  }
  for (const m of c.localMemories ?? []) {
    const add = (suffix: string, fact: string, note?: string) =>
      sources.set("local." + m.source + suffix, {
        section: "familiar",
        candidate: m.source,
        fact,
        note,
      });
    const parts = [
      m.sleepMinutes !== null && Math.round(m.sleepMinutes) + " min sleep",
      m.hrvMs !== null && Math.round(m.hrvMs) + " ms HRV",
      m.scores && "energy " + m.scores.energy + "/5",
      m.scores && "soreness " + m.scores.soreness + "/5",
      m.scores && "rested " + m.scores.rested + "/5",
      m.scores && "motivation " + m.scores.motivation + "/5",
    ].filter(Boolean);
    add("", ["One earlier matched morning", ...parts].join(", "), m.note);
    const w = m.workout;
    if (w)
      add(
        ".workout",
        "One recorded session that day: " +
          w.activity +
          (w.difficulty
            ? " (" + w.difficulty + ", " + w.satisfaction + ")"
            : ""),
        w.note,
      );
    const changes = [
      m.energyChange !== null &&
        "energy changed by " + m.energyChange + " points",
      m.hrvChangeMs !== null && "HRV changed by " + m.hrvChangeMs + " ms",
    ].filter(Boolean);
    if (changes.length) add(".next", "Next morning: " + changes.join(", "));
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
      "familiar",
      "memory",
      "One earlier morning recalled by note, separate from group counts. " +
        [ratings(memory.scores), ...readings].join(", "),
      undefined,
      memory.note,
    );
    memory.workouts.forEach((w, i) =>
      past(
        "familiar",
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
        "familiar",
        "memory.next",
        "Morning after that recalled day: " + ratings(memory.nextScores),
      );
  }
  return sources;
}
