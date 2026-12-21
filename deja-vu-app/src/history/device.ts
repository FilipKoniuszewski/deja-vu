import { readMorning } from "../checkin/store";
import { morningSync } from "../sync/store";
import { Platform } from "react-native";
import { openHistory, type HistoryStore } from "./store";

let pending: ReturnType<typeof connect> | undefined;
async function connect() {
  if (Platform.OS !== "ios") throw Error("iPhone only");
  const { openDatabaseAsync } = await import("expo-sqlite");
  const secure = await import("expo-secure-store");
  const { uuid } = await import("expo-modules-core");
  const name = "dejavu.reportHistory.key.v1";
  let key = await secure.getItemAsync(name);
  if (!key) {
    key = (uuid.v4() + uuid.v4()).replaceAll("-", "");
    await secure.setItemAsync(name, key, {
      keychainAccessible: secure.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  }
  if (!/^[a-f0-9]{64}$/i.test(key)) throw Error("Invalid history key");
  const db = await openDatabaseAsync("reports.db", { useNewConnection: true });
  try {
    await db.execAsync(`PRAGMA key = "x'${key}'"`);
    if (!(await db.getFirstAsync("PRAGMA cipher_version")))
      throw Error("Encrypted history unavailable");
    const store = await openHistory(db);
    return {
      ...store,
      sync: morningSync(db, uuid.v4, readMorning),
      async saveLocal(...args: Parameters<HistoryStore["saveLocal"]>) {
        if (await store.saveLocal(...args)) historyChanged();
      },
      async save(...args: Parameters<HistoryStore["save"]>) {
        await store.save(...args);
        historyChanged();
      },
    };
  } catch {
    await db.closeAsync();
    throw Error("History unavailable");
  }
}
export function historyStore() {
  return (pending ??= connect().catch(() => {
    pending = undefined;
    throw Error("History unavailable");
  }));
}

let revision = 0;
const listeners = new Set<() => void>();
export const historyRevision = () => revision;
export function subscribeHistory(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function historyChanged() {
  revision++;
  listeners.forEach((fn) => fn());
}

const deletions = new Set<() => void>();
let currentReport: string | undefined;
export function trackCurrentReport(id: string) {
  currentReport = id;
}
let removed = 0;
export const deletionRevision = () => removed;
export function subscribeDeletion(fn: () => void) {
  deletions.add(fn);
  return () => {
    deletions.delete(fn);
  };
}
export async function deleteReports(id?: string) {
  const db = await historyStore();
  if (id === undefined) await db.clear();
  else await db.remove(id);
  if (id === undefined || id === currentReport) {
    removed++;
    currentReport = undefined;
    deletions.forEach((fn) => fn());
  }
  historyChanged();
}
