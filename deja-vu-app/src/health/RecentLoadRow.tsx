import { useEffect, useState, useSyncExternalStore } from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors as c } from "../colors";
import { shiftDay } from "./dayNavigation";
import { zoneRevision, subscribeZones } from "./zoneStore";
import { loadBefore, lookback, type RecentLoad } from "./recentLoad";

type Result = Map<number, RecentLoad> | null;
export function useRecentLoad(days: readonly { date: number }[]) {
  const revision = useSyncExternalStore(subscribeZones, zoneRevision);
  const [loaded, setLoaded] = useState<{
    days: typeof days;
    revision: number;
    result: Result;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const start = shiftDay(days[0].date, -lookback);
    const end = days[days.length - 1].date;
    import("./workouts")
      .then(({ readLoadRecords }) => readLoadRecords(start, end, signal))
      .then((records) => {
        if (!signal.aborted)
          setLoaded({
            days,
            revision,
            result: new Map(
              days.map(({ date }) => [date, loadBefore(date, records)]),
            ),
          });
      })
      .catch(() => {
        if (!signal.aborted) setLoaded({ days, revision, result: null });
      });
    return () => controller.abort();
  }, [days, revision]);
  return loaded?.days === days && loaded.revision === revision
    ? loaded.result
    : undefined;
}

export function RecentLoadRow({
  load,
}: {
  load: RecentLoad | null | undefined;
}) {
  let detail = "Loading…";
  if (load === null) detail = "Unavailable";
  else if (load) {
    const { week, change } = load;
    if (!week.sessions) detail = "No workouts found";
    else if (week.points === null) detail = "Check zones and HR data";
    else {
      const score = Math.round(week.points) + " pts";
      if (!week.complete)
        detail =
          score + " · " + week.measured + "/" + week.sessions + " workouts";
      else if (change === null) detail = score;
      else
        detail =
          score + " · " + (change > 0 ? "+" : "") + change + "% vs usual";
      if (week.estimated || (change !== null && load.estimatedChange))
        detail += " · Estimated";
    }
  }
  return (
    <View style={s.row}>
      <Text style={s.label}>7D TRAINING LOAD</Text>
      <Text style={s.value}>{detail}</Text>
    </View>
  );
}
const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 8,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: c.tileEdge,
  },
  label: {
    color: c.muted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  value: {
    color: c.text,
    fontSize: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
});
