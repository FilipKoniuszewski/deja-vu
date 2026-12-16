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
export function createMorningStore() {
  let version = 0;
  const listeners = new Set<() => void>();
  let latest: { day: string; updatedAt: number } | undefined;
  function subscribeMorning(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }
  function checkInCutoff(day: string, refreshedAt: Date) {
    return latest?.day === day && latest.updatedAt > +refreshedAt
      ? new Date(latest.updatedAt)
      : refreshedAt;
  }
  const morningRevision = () => version;
  async function writeMorning(day: string, entry: Entry | null) {
    await write(morningKey(day), entry);
    latest =
      entry?.status === "saved"
        ? { day, updatedAt: Date.parse(entry.updatedAt) }
        : undefined;
    version++;
    listeners.forEach((listener) => listener());
  }
  return { writeMorning, morningRevision, checkInCutoff, subscribeMorning };
}
export const {
  writeMorning,
  morningRevision,
  checkInCutoff,
  subscribeMorning,
} = createMorningStore();
export async function readFeedback(uuid: string) {
  return decodeFeedback(await read(workoutKey(uuid)));
}
let feedbackVersion = 0;
const feedbackListeners = new Set<() => void>();
export const feedbackRevision = () => feedbackVersion;
export function subscribeFeedback(listener: () => void) {
  feedbackListeners.add(listener);
  return () => {
    feedbackListeners.delete(listener);
  };
}
export async function writeFeedback(uuid: string, entry: Feedback | null) {
  await write(workoutKey(uuid), entry);
  feedbackVersion++;
  feedbackListeners.forEach((listener) => listener());
}
