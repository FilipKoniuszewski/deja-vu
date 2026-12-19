import {
  historyStore,
  trackCurrentReport,
  subscribeDeletion,
  deletionRevision,
} from "../history/device";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AppState, Platform } from "react-native";
import { uuid } from "expo-modules-core";
import { fetch } from "expo/fetch";
import { vault } from "../pairing/vault";
import { reportsEnabled } from "../pairing/origin";
import {
  accessBlocked,
  accessRevision,
  subscribeAccess,
} from "../pairing/access";
import { recallDay } from "./recallDay";
import { dailySnapshot, currentSnapshot, type Snapshot } from "./dailySnapshot";
import { createReportSession, type ReportView } from "./reportSession";

const address = process.env.EXPO_PUBLIC_PRIVATE_BFF_URL;
const session =
  reportsEnabled && address && Platform.OS === "ios"
    ? createReportSession(address, vault, fetch, uuid.v4, historyStore)
    : null;
if (session) {
  subscribeAccess(session.clear);
  subscribeDeletion(session.clear);
}
const foreground = () => AppState.currentState === "active";
function subscribeForeground(callback: () => void) {
  if (!session) return () => {};
  const subscription = AppState.addEventListener("change", callback);
  return () => subscription.remove();
}

export function useDailyAI(snapshot: Snapshot | null) {
  const permission = useSyncExternalStore(subscribeAccess, accessRevision);
  const deletion = useSyncExternalStore(subscribeDeletion, deletionRevision);
  const access = permission + ":" + deletion;
  const visible = useSyncExternalStore(subscribeForeground, foreground);
  const [state, setState] = useState<{
    snapshot: Snapshot;
    access: string;
    view: ReportView;
  }>();
  const [manual, setManual] = useState<{
    snapshot: Snapshot;
    access: string;
  }>();
  const consumed = useRef<typeof manual>(undefined);
  useEffect(() => {
    if (!session || !snapshot || !visible || accessBlocked()) {
      setState(undefined);
      return;
    }
    const controller = new AbortController();
    const current = () =>
      !controller.signal.aborted &&
      foreground() &&
      permission === accessRevision() &&
      deletion === deletionRevision() &&
      !accessBlocked() &&
      currentSnapshot(snapshot);
    const update = (view?: ReportView) => {
      if (current()) {
        if (view?.versionId) trackCurrentReport(view.versionId);
        setState(view ? { view, snapshot, access } : undefined);
      }
    };
    const timer = setTimeout(() => {
      if (!current()) return;
      const requested =
        manual?.snapshot === snapshot &&
        manual.access === access &&
        consumed.current !== manual;
      consumed.current = manual;
      void session
        .run({
          date: snapshot.day.date,
          mode: requested ? "manual" : "automatic",
          current,
          signal: controller.signal,
          build: (consent) =>
            dailySnapshot(snapshot, consent, controller.signal),
          recall:
            address && process.env.EXPO_PUBLIC_PRIVATE_MEMORY_ENABLED === "true"
              ? (note, exchange, signal) =>
                  recallDay(address, snapshot, note, exchange, signal)
              : undefined,
          loading: () => update({ status: "loading" }),
        })
        .then(update);
    }, 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [snapshot, access, visible, manual]);
  if (
    !snapshot ||
    !visible ||
    state?.snapshot !== snapshot ||
    state.access !== access
  )
    return;
  return { ...state.view, regenerate: () => setManual({ snapshot, access }) };
}
