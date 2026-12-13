export const satisfactions = ["Disappointed", "Neutral", "Satisfied"] as const;
export const difficulties = [
  "Easier than expected",
  "As expected",
  "Harder than expected",
] as const;
export type Satisfaction = (typeof satisfactions)[number];
export type Difficulty = (typeof difficulties)[number];

const feelings = ["Worse", "The same", "Better"] as const;
type Saved = {
  status: "saved";
  note: string;
  recordedAt: string;
  updatedAt: string;
};
type Legacy = Saved & { feeling: (typeof feelings)[number] };
type Rating = Saved & {
  version: 2;
  satisfaction: Satisfaction;
  difficulty: Difficulty;
  legacy?: Legacy;
};
export type Feedback = { status: "skipped" } | Legacy | Rating;
export const workoutNoteLimit = 240;

export function makeFeedback(
  satisfaction: Satisfaction,
  difficulty: Difficulty,
  note: string,
  previous: Feedback | null,
  now: Date,
): Rating {
  if (
    !satisfactions.includes(satisfaction) ||
    !difficulties.includes(difficulty) ||
    note.length > workoutNoteLimit
  )
    throw new Error("Invalid feedback");
  const updatedAt = now.toISOString();
  const saved = previous?.status === "saved" ? previous : null;
  // New questions need a fresh response timestamp, even for an older workout.
  const legacy = saved && "feeling" in saved ? saved : saved?.legacy;
  return {
    version: 2,
    status: "saved",
    satisfaction,
    difficulty,
    note: note.trim(),
    recordedAt: saved && "version" in saved ? saved.recordedAt : updatedAt,
    updatedAt,
    ...(legacy ? { legacy } : {}),
  };
}

function isSaved(value: unknown): value is Saved {
  return (
    !!value &&
    typeof value === "object" &&
    "status" in value &&
    value.status === "saved" &&
    "note" in value &&
    typeof value.note === "string" &&
    value.note.length <= workoutNoteLimit &&
    "recordedAt" in value &&
    typeof value.recordedAt === "string" &&
    "updatedAt" in value &&
    typeof value.updatedAt === "string"
  );
}
function isLegacy(value: unknown): value is Legacy {
  return (
    isSaved(value) &&
    !("version" in value) &&
    "feeling" in value &&
    feelings.some((f) => f === value.feeling)
  );
}
function isRating(value: unknown): value is Rating {
  return (
    isSaved(value) &&
    "version" in value &&
    value.version === 2 &&
    "satisfaction" in value &&
    satisfactions.some((s) => s === value.satisfaction) &&
    "difficulty" in value &&
    difficulties.some((d) => d === value.difficulty) &&
    (!("legacy" in value) || isLegacy(value.legacy))
  );
}
export function decodeFeedback(raw: string | null): Feedback | null {
  if (raw === null) return null;
  const value = JSON.parse(raw);
  if (value?.status === "skipped") return { status: "skipped" };
  if (isLegacy(value) || isRating(value)) return value;
  throw new Error("Invalid stored workout check-in");
}
