import { isBoundaries, type Boundaries } from "./zones";

const key = (sport: number) => "dejavu.zones.v1." + sport;
export async function readZones(sport: number) {
  const store = await import("expo-secure-store");
  const raw = await store.getItemAsync(key(sport));
  if (raw === null) return null;
  const values: unknown = JSON.parse(raw);
  if (!isBoundaries(values)) throw new Error("Invalid zone settings");
  return values;
}
export async function saveZones(sport: number, values: Boundaries) {
  const store = await import("expo-secure-store");
  if (!isBoundaries(values)) throw new Error("Invalid zone settings");
  await store.setItemAsync(key(sport), JSON.stringify(values), {
    keychainAccessible: store.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  revision++;
  listeners.forEach((listener) => listener());
}

let revision = 0;
const listeners = new Set<() => void>();
export const zoneRevision = () => revision;
export function subscribeZones(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
