import { weeklyLoadText } from "./overview";
import { Skeleton } from "../Skeleton";
import { useEffect, useState, useSyncExternalStore } from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors as c } from "../colors";
import { shiftDay } from "./dayNavigation";
import { zoneRevision, subscribeZones } from "./zoneStore";
import {
  dailyLoad,
  type DailyLoad,
  lookback,
  type RecentLoad,
} from "./recentLoad";

type Result = Map<number, DailyLoad> | null;
export function useRecentLoad(days: readonly { date: number }[]) {
  const revision = useSyncExternalStore(subscribeZones, zoneRevision);
  const [loaded, setLoaded] = useState<{
    days: typeof days;
    revision: number;
    result: Result;
  }>();
  useEffect(() => {
    // Nothing to score until Apple Health has loaded.
    if (!days.length) return;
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
              days.map(({ date }) => [date, dailyLoad(date, records)]),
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
  const [value, unit] =
    summary?.score?.split(" ") ?? (summary ? ["—", "pts"] : []);
  return (
    <View
      style={s.row}
      accessible={!!summary}
      accessibilityLabel={
        summary
          ? ["Training load, previous 7 days", summary.score, summary.detail]
              .filter(Boolean)
              .join(", ")
          : undefined
      }
    >
      <View style={s.heading}>
        <Text style={s.label}>Load · 7 days</Text>
        {!!value && (
          <Text style={s.value}>
            {value}
            <Text style={s.unit}> {unit}</Text>
          </Text>
        )}
      </View>
      {!summary ? (
        <View
          style={{ minWidth: 120, minHeight: 16, justifyContent: "center" }}
        >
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
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    justifyContent: "space-between",
    columnGap: 12,
    rowGap: 2,
    paddingHorizontal: 4,
    minHeight: 28,
  },
  heading: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    gap: 8,
  },
  detail: { color: c.muted, fontSize: 13, lineHeight: 18, flexShrink: 1 },
  label: { color: c.muted, fontSize: 13, fontWeight: "600" },
  value: {
    color: c.text,
    fontSize: 17,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  unit: { color: c.muted, fontSize: 12, fontWeight: "600" },
});
