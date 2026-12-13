import { decode, type Entry } from "./morning";
import { decodeFeedback, type Feedback } from "./workout";

async function read(key: string) {
  const store = await import("expo-secure-store");
  return store.getItemAsync(key);
}
async function write(key: string, entry: Entry | Feedback | null) {
  const store = await import("expo-secure-store");
  if (entry === null) return store.deleteItemAsync(key);
  await store.setItemAsync(key, JSON.stringify(entry), {
    keychainAccessible: store.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}
const morningKey = (day: string) => "dejavu.morning.v1." + day;
const workoutKey = (uuid: string) => "dejavu.workout.v1." + uuid;
export async function readMorning(day: string) {
  return decode(await read(morningKey(day)));
}
export function writeMorning(day: string, entry: Entry | null) {
  return write(morningKey(day), entry);
}
export async function readFeedback(uuid: string) {
  return decodeFeedback(await read(workoutKey(uuid)));
}
export function writeFeedback(uuid: string, entry: Feedback | null) {
  return write(workoutKey(uuid), entry);
}
