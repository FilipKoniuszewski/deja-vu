const levels = ["Recovery", "Easy", "Moderate", "Hard", "Very hard"] as const;

// Use only observed intervals for both HR metrics. Missing time earns no points.
export function estimateIntensity(totals: number[], seconds: number) {
  const duration = seconds * 1000;
  if (
    totals.length !== 5 ||
    totals.some((ms) => !Number.isFinite(ms) || ms < 0) ||
    !Number.isFinite(duration) ||
    duration <= 0
  )
    return null;
  const covered = totals.reduce((sum, ms) => sum + ms, 0);
  // Session duration is rounded to the nearest second.
  if (covered < duration * 0.8 || covered > duration + 500) return null;
  const weighted = totals.map((ms, i) => ms * (i + 1));
  const sum = weighted.reduce((a, b) => a + b, 0);
  const mean = sum / covered;
  const load = {
    points: sum / 60000,
    byZone: weighted.map((ms) => ms / 60000),
  };
  const index = Math.round(mean) - 1;
  return {
    load,
    label: levels[index],
    index,
    mean,
    highTime: totals[3] + totals[4],
  };
}
