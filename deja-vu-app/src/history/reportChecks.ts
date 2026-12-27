import type { ReportSources } from "../recall/reportSources";
// Keep the local audit vocabulary closed. No notes, dates or measurements.
const labels = {
  cycling: "Comparing rides",
  running: "Comparing runs",
  swimming: "Comparing swims",
  strength: "Comparing strength sessions",
  kept: "Kept the original rating sample",
  offSport: "Omitted ratings because none covered the requested sport",
  empty: "No local training observation selected",
  split: "Expanded the zero count into ratings before selection",
  load: "Prioritized the question about recovery after training load",
  matches: "No similar mornings for training comparisons",
  input: "Missing workout history or morning context",
  hint: "No usable search hint for the note",
  legacy: "Kept the combined history section",
  baseline: "Kept a specific historical comparison",
  combined: "Included ratings for the same sport with separate source dates",
  freshRatings:
    "Kept new ratings because the recent comparison covered as many days",
  larger: "Kept the larger rating sample to keep Training short",
  priority: "Kept the existing ratings instead of comparing measurements",
  direct: "Prioritized the question about ratings",
  sparse: "Too few ratings for this sport or no rated section",
  ratings: "Selected ratings for the requested sport",
  historical:
    "No sport specified. Checked the most frequent sport on matched days",
  sport: "No supported sport identified in the note",
  tie: "No single most frequent sport on matched days",
  sequenceMissing: "Previous sport unconfirmed for yesterday",
  sequenceSparse: "Sequence needs 3 days and 5 comparison days",
  sequenceSmall: "Sequence duration difference below 5 min or 10%",
  sequence: "Selected the previous-day sport comparison",
  days: "Matched days with usable durations",
  other: "Other days with usable durations",
  short: "Duration comparison needs 3 matched and 5 other days",
  close: "Duration difference below 5 min or 10%",
  duration: "Selected the duration comparison",
  summary: "Selected the duration summary for the requested sport",
  repeat: "Skipped a recently shown duration or sequence",
  ratingSparse: "Too few pairs with two usable ratings",
  ratingTied: "Equal counts of harder sessions in both groups",
  ratingConflict: "The rated pairs did not confirm the HR contrast",
  ratingQualified: "Paired difficulty comparison available",
  ratingRead: "Some workout ratings could not be read",
  index: "Workout measurements unavailable",
  unsupported: "No power or pace comparison for this sport",
  pairs:
    "Pairs by sport, available setting and duration within 10% (minimum 3)",
  power: "Pairs with power on both rides (minimum 3)",
  pace: "Pairs with pace on both workouts (minimum 3)",
  effort: "Pairs within 5% of each other in power or pace",
  heart: "Of those, pairs with both heart rates (minimum 3)",
  smallHeart: "Heart rate difference below 3 bpm",
  heartSpread:
    "Selected paired HR differences after a recent power or pace comparison",
  spread: "Close medians. Checked individual pairs across at least 6 days",
  small: "Power or pace difference below 3% without a qualifying HR difference",
  measured: "Selected the paired workout comparison",
  recent: "Skipped a recently shown measurement comparison",
  interrupted: "Local comparison did not finish",
  baselineRepeat: "Skipped a recently shown personal comparison",
  baselineKept:
    "Existing training section took priority over the personal comparison",
} as const;

export type Check = { code: keyof typeof labels; count?: number };
export type Explain = (code: Check["code"], count?: number) => void;

export function readChecks(value: unknown): Check[] | undefined {
  if (!Array.isArray(value) || !value.length || value.length > 24) return;
  const checks: Check[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return;
    const { code, count } = item;
    if (typeof code !== "string" || !Object.hasOwn(labels, code)) return;
    if (
      count !== undefined &&
      (!Number.isInteger(count) || count < 0 || count > 365)
    )
      return;
    checks.push({
      code: code as Check["code"],
      ...(count !== undefined && { count }),
    });
  }
  return checks;
}

export function checkLine({ code, count }: Check) {
  return (
    "Training check · " +
    labels[code] +
    (count === undefined ? "" : " · " + count)
  );
}

const sports = ["cycling", "running", "swimming", "strength"] as const;
export type SportCode = (typeof sports)[number];
type TrainingTopic =
  `${SportCode}/${"output" | "difficulty" | "spread" | "heartSpread" | "duration" | "sequence" | "summary"}`;
export type RecentReport = { text: string; topic?: TrainingTopic };

export function savedTrainingTopic(
  checks: readonly Check[],
  training: ReportSources["Training"],
) {
  return trainingTopic(new Set(checks.map(({ code }) => code)), training);
}

// A spread can be evaluated even when a different observation wins.
export function trainingTopic(
  codes: ReadonlySet<Check["code"]>,
  training?: ReportSources["Training"],
): TrainingTopic | undefined {
  const sport = sports.find((k) => codes.has(k));
  if (!sport) return;
  if (codes.has("measured")) {
    if (training?.some((group) => group.metric === "ratedMatch"))
      return `${sport}/difficulty`;
    const kind =
      (["heartSpread", "spread"] as const).find((k) => codes.has(k)) ??
      "output";
    return `${sport}/${kind}`;
  }
  const kind = (["sequence", "duration", "summary"] as const).find((k) =>
    codes.has(k),
  );
  return kind ? `${sport}/${kind}` : undefined;
}
