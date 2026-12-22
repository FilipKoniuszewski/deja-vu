const verdicts = ["match", "conflict", "other"] as const;
const skipped = [
  "late",
  "not indexed",
  "no earlier notes",
  "no candidates",
  "failed",
] as const;
export type Verdict = (typeof verdicts)[number];
/** One earlier note the search returned, in search order. */
export type CheckedNote = {
  day: string;
  score?: number;
  verdict?: Verdict;
  reason?: string;
};
/**
 * How the note memory search went for one report. It stays with the saved
 * version on this iPhone and is never sent anywhere.
 */
export type MemoryCheck =
  | { outcome: (typeof skipped)[number] }
  | { outcome: "verified"; candidates: CheckedNote[] };

const isVerdict = (v: unknown): v is Verdict =>
  verdicts.includes(v as Verdict);
const reason = (v: unknown) =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, 240) : undefined;
const day = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Qdrant cosine similarity, rounded for display. */
export function readScore(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.round(value * 1000) / 1000
    : undefined;
}

/** The verifier's verdict and reason for each candidate, or nothing from an earlier backend. */
export function readVerdicts(value: unknown, count: number) {
  if (!Array.isArray(value) || value.length !== count) return;
  const list = value.map((v) => {
    if (!isVerdict(v?.verdict)) return;
    const text = reason(v.reason);
    return { verdict: v.verdict as Verdict, ...(text && { reason: text }) };
  });
  return list.every((v) => v !== undefined) ? list : undefined;
}

/** Reads a check saved with a report version. */
export function readMemory(text: string | null | undefined) {
  if (!text) return;
  try {
    const value = JSON.parse(text);
    if (skipped.includes(value?.outcome))
      return { outcome: value.outcome } as MemoryCheck;
    if (value?.outcome !== "verified" || !Array.isArray(value.candidates))
      return;
    const candidates: CheckedNote[] = [];
    for (const c of value.candidates) {
      if (!day(c?.day)) return;
      const score = readScore(c.score);
      const text = reason(c.reason);
      candidates.push({
        day: c.day,
        ...(score !== undefined && { score }),
        ...(isVerdict(c.verdict) && { verdict: c.verdict }),
        ...(text && { reason: text }),
      });
    }
    return candidates.length
      ? ({ outcome: "verified", candidates } as MemoryCheck)
      : undefined;
  } catch {
    return;
  }
}
