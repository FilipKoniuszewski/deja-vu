import type { Session } from "./workouts";

export const clock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
// Long HealthKit names wrap in compact rows. Keep the sport, drop the qualifier.
const shortNames: Record<string, string> = {
  "Traditional strength training": "Strength",
  "Functional strength training": "Functional strength",
  "High intensity interval training": "HIIT",
};
export const shortActivity = (activity: string) =>
  shortNames[activity] ?? activity;

/** Keeps a figure such as “1 h 23 min” on one line. */
export const unbroken = (text: string) => text.replace(/ /g, "\u00a0");

export function workoutDuration(seconds: number) {
  const h = Math.floor(seconds / 3600),
    m = Math.floor((seconds % 3600) / 60);
  return [
    h && h + " h",
    m && m + " min",
    ((!h && !m) || seconds % 60 > 0) && (seconds % 60) + " s",
  ]
    .filter(Boolean)
    .join(" ");
}

export function workoutDistance(meters: number) {
  return meters < 1000
    ? Math.round(meters) + " m"
    : (meters / 1000).toFixed(2) + " km";
}

export function paceLabel(seconds: number) {
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

const paced = ["Running", "Swimming", "Walking"];
/** Time per km, or per 100 m for swims. `null` for other sports or without distance. */
export function workoutPace(w: {
  activity: string;
  seconds: number;
  meters: number | null;
}) {
  if (!paced.includes(w.activity) || !w.meters || w.meters <= 0) return null;
  const swim = w.activity === "Swimming";
  const seconds = Math.round((w.seconds * (swim ? 100 : 1000)) / w.meters);
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  return {
    value: paceLabel(seconds),
    per: swim ? "/100 m" : "/km",
  };
}

export function workoutDetails(item: Session, includeSource = true) {
  return [
    item.meters != null && workoutDistance(item.meters),
    item.cycling &&
      (item.watts === null ? "Avg power unavailable" : item.watts + " W avg"),
    includeSource && item.source,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function zoneDuration(milliseconds: number) {
  const seconds = Math.round(milliseconds / 1000);
  const two = (n: number) => String(n).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const prefix = hours ? hours + ":" + two(minutes) : String(minutes);
  return prefix + ":" + two(seconds % 60);
}
