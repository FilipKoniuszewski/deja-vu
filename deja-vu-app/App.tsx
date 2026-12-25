import { watchNotes } from "./src/sync/device";
import { SettingsButton } from "./src/settings/Settings";
import { Skeleton } from "./src/Skeleton";
import { colors } from "./src/colors";
import { HealthPanel } from "./src/health/HealthPanel";
import { visibleBottom } from "./src/health/dayNavigation";
import { useEffect, useRef, useState } from "react";
import {
  Image,
  Platform,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import type { demo } from "../deja-vu-bff/src/mornings";
import { privateAddress } from "./src/pairing/origin";

const showDemo = process.env.EXPO_PUBLIC_SHOW_DEMO === "true";
const url = process.env.EXPO_PUBLIC_BFF_BASE_URL ?? "http://127.0.0.1:3017";
const duration = (m: number) => Math.floor(m / 60) + " h " + (m % 60) + " min";
const labels = {
  target: "Target met",
  below: "Below target",
  rest: "Rest day",
};

export default function App() {
  useEffect(() => watchNotes(privateAddress), []);
  const bottom = useRef(0);
  const [minHeight, setMinHeight] = useState(0);
  function trackPosition({
    nativeEvent: e,
  }: NativeSyntheticEvent<NativeScrollEvent>) {
    bottom.current = visibleBottom(
      e.contentOffset.y,
      e.layoutMeasurement.height,
      e.contentSize.height,
    );
  }
  function releaseSpace(event: NativeSyntheticEvent<NativeScrollEvent>) {
    trackPosition(event);
    const limit = bottom.current;
    setMinHeight((previous) => Math.min(previous, limit));
  }
  const [data, setData] = useState<typeof demo>();
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!showDemo) return;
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
      style={{ backgroundColor: colors.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[s.content, { minHeight }]}
      scrollEventThrottle={16}
      onScroll={trackPosition}
      onScrollEndDrag={releaseSpace}
      onMomentumScrollEnd={releaseSpace}
      onScrollToTop={() => setMinHeight(0)}
    >
      <StatusBar style="light" />
      <HealthPanel
        onTabChange={() => setMinHeight(bottom.current)}
        header={(day, tabs) => (
          <View style={s.row}>
            <Image
              source={require("./assets/brand/reflection-mark.png")}
              style={s.logo}
              resizeMode="contain"
              accessible
              accessibilityRole="header"
              accessibilityLabel="Deja Vu"
            />
            {tabs}
            <SettingsButton
              day={day}
              address={Platform.OS === "ios" ? privateAddress : undefined}
            />
          </View>
        )}
      />
      {showDemo && (
        <>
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
              <Skeleton loading variant="report" label="Comparing mornings">
                {null}
              </Skeleton>
            )
          ) : (
            <>
              <Text style={s.title}>
                Similar mornings{" "}
                <Text style={{ color: colors.accentText }}>
                  {data.matches.length}
                </Text>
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
                          ? colors.accent
                          : day.outcome === "rest"
                            ? colors.divider
                            : colors.steel,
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
                <Text
                  style={{
                    color: colors.text,
                    fontWeight: "700",
                    fontSize: 16,
                  }}
                >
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
        </>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
  },
  logo: { width: 58, height: 38 },
  tag: {
    color: colors.accentText,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.6,
  },
  content: {
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 48,
    gap: 17,
  },
  title: {
    fontSize: 32,
    fontWeight: "800",
    letterSpacing: -1.2,
    color: colors.text,
  },
  metric: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  body: { fontSize: 19, lineHeight: 27, color: colors.text },
  note: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  button: {
    backgroundColor: colors.secondaryAction,
    borderRadius: 18,
    padding: 18,
    alignItems: "center",
  },
  entry: {
    borderTopColor: colors.divider,
    borderTopWidth: 1,
    paddingTop: 16,
    gap: 6,
  },
});
