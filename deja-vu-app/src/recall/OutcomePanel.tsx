import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors as c } from "../colors";
import { horizons, type Horizon, type Outcomes } from "./outcomes";

const formatDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
function signed(value: number) {
  const rounded = Number(value.toFixed(1));
  return (rounded > 0 ? "+" : "") + rounded;
}
export function OutcomePanel({
  data,
  horizon,
  onSelect,
  ratesReady,
}: {
  ratesReady: boolean;
  data: Outcomes;
  horizon: Horizon;
  onSelect: (h: Horizon) => void;
}) {
  return (
    <>
      <View style={s.tabs}>
        {horizons.map((n) => (
          <Pressable
            key={n}
            accessibilityRole="tab"
            accessibilityState={{ selected: n === horizon }}
            style={[s.tab, n === horizon && s.active]}
            onPress={() => onSelect(n)}
          >
            <Text style={s.label}>
              +{n} {n === 1 ? "day" : "days"}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={s.note}>
        Average change from each matched day to{" "}
        {horizon === 1 ? "the next day" : horizon + " days later"}.
      </Text>
      <View style={s.metrics}>
        {(["hrv", "resting"] as const).map((key) => {
          const { count, mean } = data[key];
          const hrv = key === "hrv";
          if (!hrv && !ratesReady) return null;
          return (
            <View style={s.metric} key={key}>
              <Text style={s.label}>{hrv ? "HRV" : "Resting HR"}</Text>
              <Text style={[s.value, { color: hrv ? c.easier : c.accentText }]}>
                {mean === null ? "—" : signed(mean) + (hrv ? " ms" : " bpm")}
              </Text>
              <Text style={s.note}>
                {count} of {data.rows.length} paired
              </Text>
            </View>
          );
        })}
      </View>
    </>
  );
}

export function OutcomeDetail({
  row,
  horizon,
  ratesReady,
}: {
  ratesReady: boolean;
  row: Outcomes["rows"][number];
  horizon: Horizon;
}) {
  return (
    <View style={s.detail}>
      <Text style={s.label}>
        +{horizon} {horizon === 1 ? "day" : "days"} ·{" "}
        {formatDate.format(row.followUp)}
      </Text>
      {!row.inRange ? (
        <Text style={s.note}>
          Outside the history before the reference date.
        </Text>
      ) : (
        (["hrv", "resting"] as const).map((key) => {
          if (key === "resting" && !ratesReady) return null;
          const pair = row[key];
          return (
            <View key={key} style={s.line}>
              <Text style={s.note}>{key === "hrv" ? "HRV" : "Resting HR"}</Text>
              <Text style={s.label}>
                {pair
                  ? `${pair.before} → ${pair.after} ${key === "hrv" ? "ms" : "bpm"} (${signed(pair.change)})`
                  : "Missing reading"}
              </Text>
            </View>
          );
        })
      )}
    </View>
  );
}
const s = StyleSheet.create({
  tabs: {
    flexDirection: "row",
    backgroundColor: c.background,
    padding: 3,
    borderRadius: 14,
  },
  tab: {
    flex: 1,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 11,
  },
  active: { backgroundColor: c.secondaryAction },
  label: {
    fontSize: 14,
    color: c.text,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  note: { fontSize: 13, lineHeight: 19, color: c.muted },
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  metric: { flexGrow: 1, flexBasis: 106, gap: 5 },
  value: { fontSize: 22, fontWeight: "700", fontVariant: ["tabular-nums"] },
  detail: { padding: 12, borderRadius: 12, gap: 7, backgroundColor: c.panel },
  line: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 6,
    flexWrap: "wrap",
  },
});
