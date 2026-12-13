import { HealthPanel } from "./src/health/HealthPanel";
import { useEffect, useState } from "react";
import {
  ImageBackground,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import type { demo } from "../deja-vu-bff/src/mornings";

const url = process.env.EXPO_PUBLIC_BFF_BASE_URL ?? "http://127.0.0.1:3017";
const duration = (m: number) => Math.floor(m / 60) + " h " + (m % 60) + " min";
const labels = {
  target: "Target met",
  below: "Below target",
  rest: "Rest day",
};

export default function App() {
  const [data, setData] = useState<typeof demo>();
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    fetch(url + "/v1/demo/mornings", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw Error();
        return response.json();
      })
      .then(setData)
      .catch(() => setFailed(true))
      .finally(() => clearTimeout(timer));
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [attempt]);

  return (
    <ScrollView
      style={{ backgroundColor: "#090b0e" }}
      contentContainerStyle={{ paddingBottom: 70 }}
    >
      <StatusBar style="light" />
      <ImageBackground source={require("./assets/cyclist.jpg")} style={s.hero}>
        <View style={s.row}>
          <Text style={s.logo}>déjà vu</Text>
        </View>
      </ImageBackground>
      <View style={s.sheet}>
        <HealthPanel />
        <Text style={s.tag}>DEMO / MORNING REPORT</Text>
        {!data ? (
          failed ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setFailed(false);
                retry(attempt + 1);
              }}
            >
              <Text style={s.body}>
                Couldn’t load your report. Tap to retry ↻
              </Text>
            </Pressable>
          ) : (
            <Text style={s.body}>Comparing mornings…</Text>
          )
        ) : (
          <>
            <Text style={s.title}>
              Similar mornings{" "}
              <Text style={{ color: lime }}>{data.matches.length}</Text>
            </Text>
            <View style={s.row}>
              <Text style={s.metric}>HRV {data.today.hrv} ms</Text>
              <Text style={s.metric}>Sleep {duration(data.today.sleep)}</Text>
            </View>
            <Text style={s.body}>
              {data.trained
                ? `You hit your power target in ${data.reached} of ${data.trained} ${data.trained === 1 ? "workout" : "workouts"}.`
                : "No workouts to compare."}
            </Text>
            <View style={[s.row, { gap: 5 }]}>
              {data.matches.map((day) => (
                <View
                  key={day.date}
                  style={{
                    flex: 1,
                    height: 5,
                    borderRadius: 3,
                    backgroundColor:
                      day.outcome === "target"
                        ? lime
                        : day.outcome === "rest"
                          ? "#373a40"
                          : "#a2abb9",
                  }}
                />
              ))}
            </View>
            <Text style={s.note}>
              Match criteria · HRV ±5 ms / Sleep ±30 min
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              style={s.button}
              onPress={() => setExpanded(!expanded)}
            >
              <Text style={{ fontWeight: "700", fontSize: 16 }}>
                {expanded ? "Hide details   ↑" : "Compare mornings   ↓"}
              </Text>
            </Pressable>
            {expanded &&
              data.matches.map((day) => (
                <View key={day.date} style={s.entry}>
                  <View style={s.row}>
                    <Text style={s.metric}>{day.date}</Text>
                    <Text style={s.metric}>{labels[day.outcome]}</Text>
                  </View>
                  <Text style={s.note}>
                    HRV {day.hrv} ms / Sleep {duration(day.sleep)}
                  </Text>
                </View>
              ))}
          </>
        )}
      </View>
    </ScrollView>
  );
}

const lime = "#d2fb63";
const s = StyleSheet.create({
  hero: { aspectRatio: 0.87, paddingHorizontal: 24, paddingTop: 66 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
  },
  logo: {
    fontSize: 31,
    letterSpacing: -1.6,
    fontWeight: "900",
    fontStyle: "italic",
    color: "white",
  },
  tag: { color: lime, fontSize: 11, fontWeight: "800", letterSpacing: 1.6 },
  sheet: {
    marginTop: -44,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    backgroundColor: "#090b0e",
    padding: 24,
    gap: 17,
  },
  title: {
    fontSize: 32,
    fontWeight: "800",
    letterSpacing: -1.2,
    color: "white",
  },
  metric: {
    color: "white",
    fontSize: 15,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  body: { fontSize: 19, lineHeight: 27, color: "#dce0e5" },
  note: { color: "#a6afb9", fontSize: 13, lineHeight: 19 },
  button: {
    backgroundColor: lime,
    borderRadius: 18,
    padding: 18,
    alignItems: "center",
  },
  entry: {
    borderTopColor: "#30343b",
    borderTopWidth: 1,
    paddingTop: 16,
    gap: 6,
  },
});
