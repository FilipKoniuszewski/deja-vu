import type { Scores } from "../checkin/morning";

// Keep each rating with its label and preserve the original soreness scale.
export function morningRatings(scores: Scores | null | undefined) {
  if (!scores) return null;
  return [
    `Energy\u00a0${scores.energy}/5`,
    `Soreness\u00a0${scores.soreness}/5`,
    `Motivation\u00a0${scores.motivation}/5`,
    `Rested\u00a0${scores.rested}/5`,
  ].join(" · ");
}
