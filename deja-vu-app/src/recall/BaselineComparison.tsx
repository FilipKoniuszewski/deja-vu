import { Text, StyleSheet, View } from "react-native";
import { colors as c } from "../colors";
import { baselineContext, signedPercent } from "./baselineContext";
import type { Horizon } from "./outcomes";

export function BaselineComparison({
  rows,
  horizon,
}: {
  rows: Parameters<typeof baselineContext>[0];
  horizon: Horizon;
}) {
  const average = baselineContext(rows);
  return average ? (
    <BaselineValues average={average} horizon={horizon} />
  ) : null;
}

export function BaselineValues({
  average,
  horizon,
}: {
  average: NonNullable<ReturnType<typeof baselineContext>>;
  horizon: Horizon;
}) {
  const when = horizon === 1 ? "Next morning" : "After " + horizon + " days";
  return (
    <View style={s.section}>
      <Text style={s.label}>
        HRV vs. prior 28-day average · {average.count} pairs
      </Text>
      <View style={s.row}>
        <Text style={s.value}>Start {signedPercent(average.before)}</Text>
        <Text style={s.value}>
          {when} {signedPercent(average.after)}
        </Text>
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  section: { gap: 6, paddingBottom: 12 },
  label: { fontSize: 13, lineHeight: 19, color: c.muted },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 6,
  },
  value: {
    color: c.text,
    fontSize: 14,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
});
