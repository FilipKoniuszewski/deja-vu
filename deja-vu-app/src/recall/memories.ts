import type { Scores } from "../checkin/morning";
import { shiftDay } from "../health/dayNavigation";
import type { Match } from "./morningDifferences";
import type { Outcomes } from "./outcomes";
import type { SessionOutcome } from "./trainingSummary";

type Session = Pick<
  SessionOutcome,
  "id" | "activity" | "start" | "rating" | "note"
>;
export type MemoryInputs<T extends Session = SessionOutcome> = {
  matches: readonly Match[];
  sessions: readonly T[];
  nextDay: Outcomes;
  scores?: ReadonlyMap<number, Scores>;
  notes?: ReadonlyMap<number, string>;
};

export function memories<T extends Session = SessionOutcome>({
  matches,
  sessions,
  nextDay,
  scores,
  notes,
}: MemoryInputs<T>) {
  const unique = [...new Map(sessions.map((s) => [s.id, s])).values()].sort(
    (a, b) => a.start - b.start,
  );
  const candidates = matches.flatMap((match) => {
    const { date } = match;
    const next = shiftDay(date, 1);
    const morning = scores?.get(date);
    const note = morning && notes?.get(date);
    const workouts = unique.filter((s) => s.start >= date && s.start < next);
    const featured =
      workouts.find((s) => s.rating && s.note?.trim()) ??
      workouts.find((s) => s.rating) ??
      workouts.find((s) => s.note?.trim()) ??
      workouts[0];
    const hasNote = !!(note?.trim() || featured?.note?.trim());
    if (!morning && !featured?.rating && !hasNote) return [];
    const row = nextDay.rows.find(
      (r) => r.date === date && r.inRange && r.followUp === next,
    );
    const after = row && scores?.get(next);
    const energy = morning && after ? after.energy - morning.energy : null;
    const hrv = row?.hrv?.change ?? null;
    // Use availability only. The direction of a rating or change never promotes a day.
    const coverage =
      Number(!!morning) + Number(!!featured?.rating) + Number(hasNote);
    return [
      {
        match,
        morning,
        note,
        workouts,
        featured,
        energy,
        hrv,
        coverage,
        followUp: energy !== null || hrv !== null,
      },
    ];
  });
  const selected: typeof candidates = [];
  const sports = new Set<string>();
  const fresh = (c: (typeof candidates)[number]) =>
    Number(!!c.featured && !sports.has(c.featured.activity));
  while (candidates.length && selected.length < 5) {
    candidates.sort(
      (a, b) =>
        b.coverage - a.coverage ||
        Number(b.followUp) - Number(a.followUp) ||
        fresh(b) - fresh(a) ||
        b.match.score - a.match.score ||
        b.match.date - a.match.date,
    );
    const choice = candidates.shift()!;
    selected.push(choice);
    if (choice.featured) sports.add(choice.featured.activity);
  }
  return selected;
}
