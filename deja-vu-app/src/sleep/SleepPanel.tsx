import Constants from "expo-constants";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import type { nights } from "./nights";

const supported =
  Platform.OS === "ios" && Constants.executionEnvironment !== "storeClient";
const formatDay = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
});

export function SleepPanel() {
  const [rows, setRows] = useState<ReturnType<typeof nights>>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  async function load() {
    setLoading(true);
    setRows([]);
    setMessage("");
    try {
      const { readSleep } = await import("./health");
      const result = await readSleep();
      if (!result) setMessage("Apple Health is unavailable on this device.");
      else {
        setRows(result);
        if (result.every((n) => n.minutes === null))
          setMessage(
            "No sleep found. Check sleep access for Déjà Vu and your sleep sources in Apple Health.",
          );
      }
    } catch {
      setMessage("Couldn’t read sleep. Unlock your iPhone and try again.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <View style={s.panel}>
      <Text style={s.tag}>APPLE HEALTH / ON DEVICE</Text>
      <Text style={s.title}>Last seven nights</Text>
      <Text style={s.note}>
        {supported
          ? "Read sleep from AutoSleep or Apple Health. Your sleep stays on this iPhone and is separate from the demo."
          : "Open the iOS development build on your iPhone to read sleep."}
      </Text>
      {rows.map(({ date, minutes, source }) => (
        <View key={date} style={s.row}>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>{formatDay.format(date)}</Text>
            {source && <Text style={s.note}>{source}</Text>}
          </View>
          <Text style={s.label}>
            {minutes === null
              ? "No data"
              : Math.floor(minutes / 60) + " h " + (minutes % 60) + " min"}
          </Text>
        </View>
      ))}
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
                ? "REFRESH SLEEP"
                : "READ SLEEP"}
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
    fontSize: 12,
    letterSpacing: 1.2,
    fontWeight: "700",
  },
  note: { color: "#b8bfc7", lineHeight: 20, fontSize: 14 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: "#30343b",
    paddingTop: 10,
  },
  label: { color: "white", fontWeight: "600", fontVariant: ["tabular-nums"] },
  button: {
    alignItems: "center",
    padding: 15,
    borderRadius: 15,
    backgroundColor: "#273125",
  },
});
