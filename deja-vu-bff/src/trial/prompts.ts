export const variants = ["A", "B", "C"] as const;
export type Variant = (typeof variants)[number];

const coach =
  "Write with the perspective of a professional endurance coach specializing in triathlon, swimming, cycling and running. Explain past experiences without prescribing training.";

const personalization = [
  "Help the athlete recognize an experience they might miss in individual metrics. Aim for 45–60 words.",
  "Prefer a meaningful contrast today involving recent training or a personal baseline when supplied. Skip routine readings.",
  "Treat today's scores as levels and historical changes as changes. Never say today's situation repeated unless that exact combination is counted.",
  "Keep one training insight and one next-morning insight. If shared counts are absent, use only one supported outcome. Never infer overlap from separate totals or source identifiers.",
  "When evidence is sparse, state what was recorded and what is missing, then stop. Keep internal limits and group labels out of the prose.",
].join(" ");

export function instructionsFor(variant: Variant, base: string) {
  if (variant === "A") return base;
  return [coach, base, ...(variant === "C" ? [personalization] : [])].join(" ");
}
