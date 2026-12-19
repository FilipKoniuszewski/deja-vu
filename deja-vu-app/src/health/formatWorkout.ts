import type { Session } from "./workouts";

export const clock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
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
