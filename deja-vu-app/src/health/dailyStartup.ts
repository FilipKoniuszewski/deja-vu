import { localDay } from "../checkin/morning";
import { clock } from "./formatWorkout";

// Remember the first successful user-initiated read, never the health records.
const key = "dejavu.daily.startup.v1";
export async function dailyEnabled() {
  const store = await import("expo-secure-store");
  return (await store.getItemAsync(key)) === "1";
}
export async function enableDaily() {
  const store = await import("expo-secure-store");
  await store.setItemAsync(key, "1", {
    keychainAccessible: store.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export function shouldAdvanceDaily(
  selected: number | null,
  snapshot: Date | undefined,
  now: Date,
) {
  if (!snapshot || selected === null) return false;
  const previous = new Date(snapshot).setHours(0, 0, 0, 0);
  return selected === previous && previous < new Date(now).setHours(0, 0, 0, 0);
}

const readDate = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
});

export function refreshLabel(loadedAt: Date, today: string, partial: boolean) {
  const date =
    localDay(loadedAt) === today ? "" : readDate.format(loadedAt) + " · ";
  return (
    (partial ? "Partial update · " : "Updated ") + date + clock.format(loadedAt)
  );
}
