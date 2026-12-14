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
}
