import { useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { localDay } from "./checkin/morning";

const listeners = new Set<() => void>();
let stop: (() => void) | undefined;
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!stop) {
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      clearTimeout(timer);
      const now = new Date();
      const midnight = new Date(now).setHours(24, 0, 0, 0);
      timer = setTimeout(refresh, midnight - +now);
      listeners.forEach((fn) => fn());
    }
    const sub = AppState.addEventListener("change", refresh);
    stop = () => {
      clearTimeout(timer);
      sub.remove();
    };
    refresh();
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      stop?.();
      stop = undefined;
    }
  };
}
const today = () => localDay(new Date());
export function useToday() {
  return useSyncExternalStore(subscribe, today);
}
