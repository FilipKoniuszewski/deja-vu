import { weeklyLoadText } from "./overview";
import { Skeleton } from "../Skeleton";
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
  const summary = load === undefined ? null : weeklyLoadText(load);
  return (
    <View style={s.row}>
      <View style={s.heading}>
        <Text style={s.label}>LOAD · PREVIOUS 7 DAYS</Text>
        {!!summary?.score && <Text style={s.value}>{summary.score}</Text>}
      </View>
      {!summary ? (
        <View style={{ minHeight: 16, justifyContent: "center" }}>
          <Skeleton
            loading
            variant="line"
            label="Loading seven-day training load"
          >
            {null}
          </Skeleton>
        </View>
      ) : summary.detail ? (
        <Text style={s.detail}>{summary.detail}</Text>
      ) : null}
    </View>
  );
}
const s = StyleSheet.create({
  row: {
    gap: 6,
    marginTop: 8,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: c.tileEdge,
  },
  heading: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  detail: { color: c.muted, fontSize: 13, lineHeight: 18 },
  label: {
    color: c.muted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  value: {
    color: c.text,
    fontSize: 15,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
});
