import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { uuid } from "expo-modules-core";
import type { MorningCheckInState } from "../checkin/MorningCheckIn";
import { localDay } from "../checkin/morning";
import { currentSnapshot, type Snapshot } from "../recall/dailySnapshot";
import { dailyPreview } from "../recall/dailyReport";
import { historyStore } from "./device";
import { localSummary } from "./localSummary";

// The settled comparison is shared by the offline card and the Local panel.
// Saving it never waits for a network request or depends on AI consent.
export function useLocalHistory(
  snapshot: Snapshot | null,
  checkIn?: MorningCheckInState,
) {
  const [failed, setFailed] = useState<Snapshot>();
  const entry = checkIn?.entry;
  const day = checkIn?.day;
  const ready = !checkIn?.busy && !checkIn?.error;
  useEffect(() => {
    if (Platform.OS !== "ios" || !snapshot || !ready || !day || !entry) return;
    let active = true;
    historyStore()
      .then(async (db) => {
        if (
          !active ||
          !currentSnapshot(snapshot) ||
          day !== localDay(new Date(snapshot.day.date))
        )
          return;
        const preview = dailyPreview(snapshot.entry, snapshot.day.date);
        await db.saveLocal(
          {
            id: uuid.v4(),
            day,
            savedAt: Date.now(),
            text: localSummary(preview),
          },
          entry.status === "saved" ? Date.parse(entry.updatedAt) : 0,
        );
        if (active) setFailed(undefined);
      })
      .catch(() => {
        if (active) setFailed(snapshot);
      });
    return () => {
      active = false;
    };
  }, [snapshot, entry, day, ready]);
  return !!snapshot && failed === snapshot;
}
