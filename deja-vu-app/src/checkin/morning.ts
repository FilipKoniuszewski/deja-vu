export const fields = [
  ["energy", "Energy", "Low", "High"],
  ["soreness", "Muscle soreness", "None", "Severe"],
  ["motivation", "Motivation", "Low", "High"],
  ["rested", "Feeling rested", "Not at all", "Fully"],
] as const;
type Metric = (typeof fields)[number][0];
export type Scores = Record<Metric, number>;
export type Entry =
  | { status: "skipped" }
  | {
      status: "saved";
      scores: Scores;
      note: string;
      recordedAt: string;
      updatedAt: string;
    };
export const noteLimit = 240;

export function localDay(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export function complete(scores: Partial<Scores>): scores is Scores {
  return fields.every(([key]) => {
    const n = scores[key];
    return n !== undefined && Number.isInteger(n) && n >= 1 && n <= 5;
  });
}
export function makeEntry(
  day: string,
  scores: Partial<Scores>,
  note: string,
  previous: Entry | null,
  now: Date,
): Entry {
  if (day !== localDay(now) || !complete(scores) || note.length > noteLimit)
    throw new Error("Invalid morning check-in");
  const updatedAt = now.toISOString();
  return {
    status: "saved",
    scores,
    note: note.trim(),
    recordedAt: previous?.status === "saved" ? previous.recordedAt : updatedAt,
    updatedAt,
  };
}
export function decode(raw: string | null): Entry | null {
  if (raw === null) return null;
  const value = JSON.parse(raw);
  if (value?.status === "skipped") return { status: "skipped" };
  if (
    value?.status === "saved" &&
    value.scores &&
    complete(value.scores) &&
    typeof value.note === "string" &&
    typeof value.recordedAt === "string" &&
    typeof value.updatedAt === "string"
  )
    return value;
  throw new Error("Invalid stored check-in");
}

// Both timestamps must belong to this morning, in chronological order.
export function eligibleMorning(
  entry: Entry | null,
  date: number,
  limit: number,
): entry is Extract<Entry, { status: "saved" }> {
  if (entry?.status !== "saved") return false;
  const saved = Date.parse(entry.recordedAt);
  const edited = Date.parse(entry.updatedAt);
  return (
    saved >= date &&
    edited >= saved &&
    edited <= Math.min(limit, new Date(date).setHours(12))
  );
}
