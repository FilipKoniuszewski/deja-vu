const levels = ["Recovery", "Easy", "Moderate", "Hard", "Very hard"] as const;

// Use only observed intervals for both HR metrics. Missing time earns no points.
export const standard = { minimum: 0.8, gap: 30, confidence: "High" } as const;
export const swimFallback = {
  minimum: 0.5,
  gap: 90,
  confidence: "Estimated",
} as const;
export type Policy =
  | typeof standard
  | (Omit<typeof swimFallback, "gap"> & { gap: 30 | 90 });

export function intensityIssue(
  totals: number[],
  seconds: number,
  policy: Policy = standard,
) {
  if (
    totals.length !== 5 ||
    totals.some((ms) => !Number.isFinite(ms) || ms < 0)
  )
    return "duration" as const;
  return coverageIssue(
    totals.reduce((sum, ms) => sum + ms, 0),
    seconds,
    policy,
  );
}

export function coverageIssue(
  covered: number,
  seconds: number,
  policy: Policy,
) {
  const duration = seconds * 1000;
  if (
    !Number.isFinite(duration) ||
    duration <= 0 ||
    !Number.isFinite(covered) ||
    covered < 0
  )
    return "duration" as const;
  // Session duration is rounded to the nearest second.
  if (covered > duration + 500) return "duration" as const;
  if (!covered) return "intervals" as const;
  if (covered < duration * policy.minimum) return "coverage" as const;
  return null;
}

export function estimateIntensity(
  totals: number[],
  seconds: number,
  policy: Policy = standard,
) {
  if (intensityIssue(totals, seconds, policy)) return null;
  const covered = totals.reduce((sum, ms) => sum + ms, 0);
  const weighted = totals.map((ms, i) => ms * (i + 1));
  const sum = weighted.reduce((a, b) => a + b, 0);
  const mean = sum / covered;
  const load = {
    points: sum / 60000,
    byZone: weighted.map((ms) => ms / 60000),
  };
  const index = Math.round(mean) - 1;
  return {
    confidence: policy.confidence,
    load,
    label: levels[index],
    index,
    mean,
    highTime: totals[3] + totals[4],
  };
}
