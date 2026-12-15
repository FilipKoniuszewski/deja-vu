import { Skeleton } from "../Skeleton";
import { useState } from "react";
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
  rates,
  onRetry,
}: {
  rates: "idle" | "loading" | "ready" | "failed";
  onRetry: () => void;
  data: Outcomes;
  horizon: Horizon;
  onSelect: (h: Horizon) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={s.dateRow}
        onPress={() => {
          if (expanded) onSelect(1);
          setExpanded(!expanded);
        }}
      >
        <Text style={[s.label, { flexShrink: 1 }]}>
          {horizon === 1
            ? "Avg change next day"
            : "Avg change after " + horizon + " days"}
        </Text>
        <Text style={[s.label, s.dateAction]}>
          {expanded ? "Back to next day" : "More dates +"}
        </Text>
      </Pressable>
      {expanded && (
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
                  {n === 1 ? "Next day" : "+" + n + " days"}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text style={s.note}>
            Only the follow-up date changes. The workouts stay the same.
          </Text>
        </>
      )}
      <View style={s.metrics}>
        {(["hrv", "resting"] as const).map((key) => {
          const { count, mean } = data[key];
          const hrv = key === "hrv";

          return (
            <View style={s.metric} key={key}>
              <Text style={s.label}>{hrv ? "HRV" : "Resting HR"}</Text>
              {!hrv && rates === "failed" ? (
                <Pressable
                  style={s.toggle}
                  accessibilityRole="button"
                  onPress={onRetry}
                >
                  <Text style={s.action}>Unavailable · Retry</Text>
                </Pressable>
              ) : (
                <Skeleton
                  loading={!hrv && rates !== "ready"}
                  label="Loading resting heart rate"
                >
                  <Text
                    style={[s.value, { color: hrv ? c.easier : c.accentText }]}
                  >
                    {mean === null
                      ? "—"
                      : signed(mean) + (hrv ? " ms" : " bpm")}
                  </Text>
                  <Text style={s.note}>
                    {count} of {data.rows.length} days
                  </Text>
                </Skeleton>
              )}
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
  dateRow: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  dateAction: { color: c.accentText, textAlign: "right", flexShrink: 1 },
  toggle: { minHeight: 44, justifyContent: "center" },
  action: {
    lineHeight: 20,
    color: c.accentText,
    fontSize: 13,
    fontWeight: "600",
  },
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
    lineHeight: 20,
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
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 6,
    flexWrap: "wrap",
  },
});
