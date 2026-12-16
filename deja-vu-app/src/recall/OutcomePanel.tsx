import { BaselineComparison } from "./BaselineComparison";
import { baselineDetail } from "./baselineContext";
import { Skeleton } from "../Skeleton";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors as c } from "../colors";
import { horizons, type Horizon, type Outcomes } from "./outcomes";

import { morningDate as formatDate } from "./morningDifferences";
function signed(value: number) {
  const rounded = Number(value.toFixed(1));
  return (rounded > 0 ? "+" : "") + rounded;
}
export function HorizonTabs({
  horizon,
  onSelect,
}: {
  horizon: Horizon;
  onSelect: (h: Horizon) => void;
}) {
  return (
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
  );
}

export type RatesState = "idle" | "loading" | "ready" | "failed";

export function OutcomePanel({
  data,
  rates,
  onRetry,
}: {
  rates: RatesState;
  onRetry: () => void;
  data: Outcomes;
}) {
  return (
    <>
      {(data.hrv.count > 0 || data.resting.count > 0 || rates !== "ready") && (
        <View style={s.metrics}>
          {(["hrv", "resting"] as const).map((key) => {
            const { count, mean } = data[key];
            const hrv = key === "hrv";
            if (!count && (hrv || rates === "ready")) return null;

            return (
              <View style={s.metric} key={key}>
                <Text style={s.label}>
                  {hrv ? "Avg HRV change" : "Avg Resting HR change"}
                </Text>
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
                      style={[
                        s.value,
                        { color: hrv ? c.easier : c.accentText },
                      ]}
                    >
                      {mean === null
                        ? "—"
                        : signed(mean) + (hrv ? " ms" : " bpm")}
                    </Text>
                    <Text style={s.note}>
                      {count} of {data.rows.length}{" "}
                      {data.rows.length === 1 ? "day" : "days"}
                    </Text>
                  </Skeleton>
                )}
              </View>
            );
          })}
        </View>
      )}
      <BaselineComparison rows={data.rows} horizon={data.horizon} />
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
  if (!row.inRange || (!row.hrv && !(ratesReady && row.resting))) return null;
  return (
    <View style={s.detail}>
      <Text style={s.label}>
        +{horizon} {horizon === 1 ? "day" : "days"} ·{" "}
        {formatDate.format(row.followUp)}
      </Text>
      {(["hrv", "resting"] as const).map((key) => {
        if (key === "resting" && !ratesReady) return null;
        const pair = row[key];
        if (!pair) return null;
        return (
          <View key={key} style={s.line}>
            <Text style={s.note}>{key === "hrv" ? "HRV" : "Resting HR"}</Text>
            <Text style={s.label}>
              {`${pair.before} → ${pair.after} ${key === "hrv" ? "ms" : "bpm"} (${signed(pair.change)})`}
            </Text>
          </View>
        );
      })}
      {row.relativeHrv && (
        <Text style={s.note}>{baselineDetail(row.relativeHrv)}</Text>
      )}
    </View>
  );
}
const s = StyleSheet.create({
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
