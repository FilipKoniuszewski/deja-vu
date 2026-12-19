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
import {
  heldView,
  holdAnswer,
  holdLook,
  shownView,
  type DailyReport,
  type Held,
} from "./heldReport";
import { createReportSession, type ReportView } from "./reportSession";
import { morningRevision, subscribeMorning } from "../checkin/store";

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

// Comparing and writing each take a few seconds. Past this, for example when the
// Mac cannot be reached, show the local summary while the request continues.
const patience = 12000;

/** `date` is today's date while its report can be shown, before the snapshot is ready. */
export function useDailyAI(
  snapshot: Snapshot | null,
  date: number | null,
): DailyReport | undefined {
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
  const checkIn = useSyncExternalStore(subscribeMorning, morningRevision);
  // Shown until the snapshot has its own answer. See heldReport.
  const [held, setHeld] = useState<Held>();
  useEffect(() => {
    if (!session || date === null || !visible || accessBlocked()) return;
    const controller = new AbortController();
    const current = () =>
      foreground() &&
      permission === accessRevision() &&
      deletion === deletionRevision() &&
      !accessBlocked();
    void session
      .peek({ date, signal: controller.signal, current })
      .then((view) => {
        if (controller.signal.aborted || !current()) return;
        if (view?.versionId) trackCurrentReport(view.versionId);
        setHeld((held) => holdLook(held, { date, access, checkIn }, view));
      });
    return () => controller.abort();
  }, [date, access, visible, checkIn]);
  const earlier = heldView(held, { date, access, checkIn });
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
        if (view?.status !== "loading")
          setHeld((held) =>
            holdAnswer(
              held,
              { date: snapshot.day.date, access, checkIn: morningRevision() },
              view,
            ),
          );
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
  const answer =
    snapshot && state?.snapshot === snapshot && state.access === access
      ? state.view
      : undefined;
  const view = visible ? shownView(answer, earlier) : undefined;
  const waiting = view?.status === "loading" && !view.text;
  const comparing = !snapshot;
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!waiting) setSlow(false);
    if (!waiting || slow) return;
    const timer = setTimeout(() => setSlow(true), patience);
    return () => clearTimeout(timer);
  }, [waiting, comparing, slow]);
  if (!view || (waiting && slow && comparing)) return;
  return {
    ...view,
    slow: waiting && slow,
    regenerate: snapshot ? () => setManual({ snapshot, access }) : undefined,
  };
}
