export const colors = {
  background: "#0A0C12",
  tileEdge: "#26394B",
  panel: "#101D2B",
  secondaryAction: "#023661",
  divider: "#3F3A42",
  steel: "#76828E",
  accent: "#DB5227",
  accentText: "#FF8056",
  easier: "#86BFF8",
  fitness: "#D4B6FF",
  improved: "#6BD9AE",
  unchanged: "#B0BECB",
  worsened: "#FF888B",
  text: "#F4F6FA",
  muted: "#B0BECB",
} as const;

// Load colors encode relative effort without judging recovery.
export const loadColors = {
  "Low load": "#C4DDF6",
  "Typical load": colors.easier,
  "High load": "#559FE9",
  "No workouts found": colors.muted,
} as const;
