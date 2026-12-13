import Constants from "expo-constants";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import type { readHealth } from "./readHealth";

type Day = NonNullable<Awaited<ReturnType<typeof readHealth>>>["rows"][number];
const supported =
  Platform.OS === "ios" && Constants.executionEnvironment !== "storeClient";
const formatDay = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
});

function DayRow({ day }: { day: Day }) {
  const {
    date,
    minutes,
    source,
    hrv,
    resting,
    count,
    hrvSource,
    restingSource,
    partial,
  } = day;
  return (
    <View style={s.row}>
      <View style={s.line}>
        <Text style={s.label}>{formatDay.format(date)}</Text>
        <Text style={s.label}>
          {minutes === null
            ? "No sleep data"
            : Math.floor(minutes / 60) + " h " + (minutes % 60) + " min"}
        </Text>
      </View>
      {source && <Text style={s.note}>Sleep · {source}</Text>}
      <View style={s.line}>
        <View style={s.metric}>
          <Text style={s.tag}>HRV{partial ? " · SO FAR" : ""}</Text>
          <Text style={s.value}>{hrv === null ? "—" : hrv + " ms"}</Text>
          {hrvSource && (
            <Text style={s.note}>
              {count} {count === 1 ? "sample" : "samples"} · {hrvSource}
            </Text>
          )}
        </View>
        <View style={s.metric}>
          <Text style={s.tag}>RESTING HR</Text>
          <Text style={s.value}>
            {resting === null ? "—" : resting + " bpm"}
          </Text>
          {restingSource && <Text style={s.note}>{restingSource}</Text>}
        </View>
      </View>
    </View>
  );
}
export function HealthPanel() {
  const [rows, setRows] = useState<Day[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [expanded, setExpanded] = useState(false);
  async function load() {
    setLoading(true);
    setMessage("");
    setRows([]);
    try {
      const { readHealth } = await import("./readHealth");
      const result = await readHealth();
      if (!result) setMessage("Apple Health is unavailable on this device.");
      else {
        setRows(result.rows);
        if (result.failed.length)
          setMessage(
            "Couldn’t load " +
              result.failed.join(", ") +
              ". Unlock your iPhone and retry.",
          );
        else if (
          result.rows.every(
            (d) => d.minutes === null && d.hrv === null && d.resting === null,
          )
        )
          setMessage(
            "No readings found. Check your data and access for Déjà Vu in Apple Health.",
          );
      }
    } catch {
      setMessage(
        "Couldn’t read Apple Health. Unlock your iPhone and try again.",
      );
    } finally {
      setLoading(false);
    }
  }
  return (
    <View style={s.panel}>
      <Text style={s.tag}>APPLE HEALTH / ON DEVICE</Text>
      <Text style={s.title}>Last seven days</Text>
      <Text style={s.note}>
        {supported
          ? "Sleep, HRV and resting heart rate stay on your iPhone."
          : "Open the iOS development build on your iPhone to read Apple Health."}
      </Text>
      {rows.length > 0 && (
        <>
          <Text style={s.note}>
            HRV · Mean SDNN from midnight to 6 am. Resting HR · Latest daily
            reading. A dash means no reading is available.
          </Text>
          {rows.slice(0, expanded ? 7 : 1).map((day) => (
            <DayRow key={day.date} day={day} />
          ))}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            style={s.toggle}
            onPress={() => setExpanded(!expanded)}
          >
            <Text style={s.label}>
              {expanded ? "Show latest only  ↑" : "Show all seven days  ↓"}
            </Text>
          </Pressable>
        </>
      )}
      {!!message && (
        <Text accessibilityLiveRegion="polite" style={s.note}>
          {message}
        </Text>
      )}
      {supported && (
        <Pressable
          accessibilityRole="button"
          disabled={loading}
          onPress={load}
          style={s.button}
        >
          <Text style={s.tag}>
            {loading
              ? "READING…"
              : rows.length
                ? "REFRESH DATA"
                : "READ HEALTH DATA"}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  panel: { backgroundColor: "#15191e", padding: 18, gap: 12, borderRadius: 22 },
  title: { fontSize: 24, fontWeight: "700", color: "white" },
  tag: {
    color: "#d2fb63",
    fontSize: 11,
    letterSpacing: 1.1,
    fontWeight: "700",
  },
  note: { color: "#b8bfc7", lineHeight: 19, fontSize: 13 },
  row: { gap: 6, borderTopWidth: 1, borderTopColor: "#30343b", paddingTop: 14 },
  line: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 12,
  },
  metric: { flexGrow: 1, flexBasis: 110, gap: 4, paddingTop: 8 },
  value: {
    color: "white",
    fontSize: 21,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  label: { color: "white", fontWeight: "600", fontVariant: ["tabular-nums"] },
  toggle: { alignItems: "center", paddingVertical: 13 },
  button: {
    alignItems: "center",
    padding: 15,
    borderRadius: 15,
    backgroundColor: "#273125",
  },
});
