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

export function workoutDetails(item: Session) {
  return [
    item.meters != null &&
      (item.meters < 1000
        ? Math.round(item.meters) + " m"
        : (item.meters / 1000).toFixed(2) + " km"),
    item.cycling &&
      (item.watts === null ? "Avg power unavailable" : item.watts + " W avg"),
    item.source,
  ]
    .filter(Boolean)
    .join(" · ");
}
