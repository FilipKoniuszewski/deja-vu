import { StyleSheet, Text, View } from "react-native";
import { colors as c } from "../colors";
import { clock } from "../health/formatWorkout";
import type { readHealth } from "../health/readHealth";

type Day = NonNullable<Awaited<ReturnType<typeof readHealth>>>["rows"][number];
export type SourceDay = Pick<
  Day,
  | "date"
  | "source"
  | "intervals"
  | "sleepingSource"
  | "sleepingCount"
  | "hrvSource"
  | "hrvReadings"
  | "count"
  | "restingSource"
  | "workouts"
>;

function samples(count: number) {
  return count + (count === 1 ? " sample" : " samples");
}

export function DataSources({ day }: { day?: SourceDay }) {
  const rows: { title: string; source?: string; details?: string[] }[] =
    [];
  if (day) {
    if (day.source || day.intervals.length)
      rows.push({
        title: "Sleep",
        source: day.source,
        details: day.intervals.map(
          ({ start, end }) => clock.format(start) + " – " + clock.format(end),
        ),
      });
    if (day.sleepingSource)
      rows.push({
        title: "Sleeping HR",
        source: day.sleepingSource,
        details: [samples(day.sleepingCount)],
      });
    if (day.hrvSource || day.hrvReadings.length)
      rows.push({
        title: "HRV",
        source: day.hrvSource,
        details: [
          samples(day.count),
          ...day.hrvReadings.map(
            ({ time, ms }) =>
              clock.format(time) + " · " + Number(ms.toFixed(2)) + " ms",
          ),
        ],
      });
    if (day.restingSource)
      rows.push({ title: "Resting HR", source: day.restingSource });
    for (const workout of day.workouts ?? [])
      if (workout.source)
        rows.push({
          title: clock.format(workout.start) + " · " + workout.activity,
          source: workout.source,
        });
  }
  return (
    <View style={s.card}>
      {rows.length ? (
        rows.map(({ title, source, details }, i) => (
          <View key={i} style={[s.row, i > 0 && s.divider]}>
            <Text accessibilityRole="header" style={s.title}>
              {title}
            </Text>
            {source && <Text style={s.source}>{source}</Text>}
            {details?.map((line, index) => (
              <Text key={index} style={s.detail}>
                {line}
              </Text>
            ))}
          </View>
        ))
      ) : (
        <Text style={[s.row, s.detail]}>
          {day
            ? "No sources available for this day."
            : "Open Daily and read Apple Health to see your sources."}
        </Text>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  card: { paddingHorizontal: 18, borderRadius: 18, backgroundColor: c.panel },
  row: { paddingVertical: 16, gap: 5 },
  divider: { borderTopWidth: 1, borderTopColor: c.tileEdge },
  title: { fontSize: 17, fontWeight: "600", color: c.text },
  source: { fontSize: 15, color: c.easier },
  detail: { fontSize: 15, color: c.muted, fontVariant: ["tabular-nums"] },
});
