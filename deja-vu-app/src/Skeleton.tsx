import { useEffect, useRef, type ReactElement } from "react";
import { AccessibilityInfo, Animated, StyleSheet, View } from "react-native";
import { colors as c } from "./colors";

/** Opacity that pulses while loading and settles at 1. Steady with reduced motion. */
export function usePulse(loading: boolean) {
  const opacity = useRef(new Animated.Value(loading ? 0.65 : 1)).current;
  const motion = useRef(false);
  useEffect(() => {
    let active = true;
    const fade = (toValue: number, duration: number) =>
      Animated.timing(opacity, {
        toValue,
        duration,
        isInteraction: false,
        useNativeDriver: true,
      });
    function update(reduced: boolean) {
      if (!active) return;
      motion.current = !reduced;
      opacity.stopAnimation();
      opacity.setValue(loading ? 0.65 : 1);
      if (loading && !reduced) {
        Animated.loop(
          Animated.sequence([fade(1, 850), fade(0.65, 850)]),
        ).start();
      }
    }
    if (!loading) {
      if (motion.current) {
        opacity.setValue(0.45);
        fade(1, 200).start();
      } else opacity.setValue(1);
      return () => opacity.stopAnimation();
    }
    update(true);
    AccessibilityInfo.isReduceMotionEnabled().then(update, () => update(true));
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      update,
    );
    return () => {
      active = false;
      subscription.remove();
      opacity.stopAnimation();
    };
  }, [loading, opacity]);
  return opacity;
}

/** Reserves the final layout while a delayed section loads, then fades in its content. Pulses only without reduced motion. */
export function Skeleton({
  loading,
  label,
  children,
  variant = "metric",
}: {
  loading: boolean;
  label: string;
  children: ReactElement | ReactElement[] | null;
  variant?:
    | "metric"
    | "cards"
    | "zones"
    | "trends"
    | "search"
    | "workout"
    | "title"
    | "line"
    | "prose"
    | "report"
    | "chart"
    | "overview";
}) {
  const gap = {
    metric: 5,
    cards: 9,
    zones: 16,
    trends: 12,
    search: 14,
    workout: 9,
    title: 0,
    line: 0,
    prose: 0,
    report: 0,
    chart: 0,
    overview: 0,
  }[variant];
  const opacity = usePulse(loading);
  return (
    <Animated.View style={{ opacity, gap }}>
      {loading ? (
        <View
          accessible
          accessibilityLabel={label}
          accessibilityState={{ busy: true }}
          style={{ gap: 9 }}
        >
          {variant === "title" ? (
            <View style={[s.bar, { width: "40%", height: 16 }]} />
          ) : variant === "line" ? (
            <View style={[s.bar, { width: "64%", height: 12 }]} />
          ) : variant === "prose" ? (
            // Bars on the 24-point line pitch of a story sentence.
            <View style={{ gap: 14, paddingVertical: 7 }}>
              <View style={[s.bar, { width: "94%" }]} />
              <View style={s.bar} />
              <View style={[s.bar, { width: "58%" }]} />
            </View>
          ) : variant === "overview" ? (
            <View style={{ gap: 16 }}>
              <View style={[s.bar, { height: 44, opacity: 0.6 }]} />
              <View style={{ flexDirection: "row", gap: 6 }}>
                {Array.from({ length: 7 }, (_, i) => (
                  <View key={i} style={[s.bar, { flex: 1, height: 54 }]} />
                ))}
              </View>
              <View style={[s.bar, { width: "45%", height: 18 }]} />
              <View style={{ flexDirection: "row", gap: 12 }}>
                <View style={[s.bar, { flex: 1, height: 68 }]} />
                <View style={[s.bar, { flex: 1, height: 68 }]} />
              </View>
            </View>
          ) : variant === "report" ? (
            <View style={{ gap: 10 }}>
              <View
                style={{ flexDirection: "row", gap: 12, marginVertical: 4 }}
              >
                <View style={[s.bar, { width: "34%", height: 12 }]} />
                <View style={[s.bar, { width: "44%", height: 12 }]} />
              </View>
              <View
                style={[s.bar, { width: "32%", height: 12, marginTop: 6 }]}
              />
              <View style={s.bar} />
              <View style={[s.bar, { width: "90%" }]} />
              <View style={[s.bar, { width: "58%" }]} />
              <View
                style={[s.bar, { width: "75%", height: 14, marginTop: 10 }]}
              />
            </View>
          ) : variant === "chart" ? (
            <ChartPlaceholder />
          ) : variant === "zones" ? (
            <View style={{ gap: 18, paddingVertical: 6 }}>
              <View
                style={{
                  height: 86,
                  borderRadius: 14,
                  backgroundColor: c.panel,
                }}
              />
              {Array.from({ length: 5 }, (_, i) => (
                <View
                  key={i}
                  style={{
                    height: 36,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                  }}
                >
                  <View style={[s.bar, { width: "19%" }]} />
                  <View style={[s.bar, { flex: 1 }]} />
                  <View style={[s.bar, { width: "14%" }]} />
                </View>
              ))}
            </View>
          ) : variant === "trends" ? (
            <View style={{ gap: 16, minHeight: 450 }}>
              <View style={[s.bar, { width: "36%", height: 18 }]} />
              {["hrv", "resting", "vo2"].map((key) => (
                <ChartPlaceholder key={key} />
              ))}
            </View>
          ) : variant === "search" ? (
            <View style={{ gap: 14 }}>
              <View
                style={{
                  backgroundColor: c.panel,
                  borderRadius: 16,
                  padding: 18,
                  gap: 14,
                }}
              >
                <View style={[s.bar, { width: "58%", height: 16 }]} />
                <View style={s.bar} />
                <View style={s.bar} />
                <View style={[s.bar, { width: "72%" }]} />
              </View>
              <View
                style={{
                  height: 48,
                  borderWidth: 1,
                  borderColor: c.tileEdge,
                  borderRadius: 16,
                }}
              />
            </View>
          ) : (
            Array.from({ length: variant === "cards" ? 2 : 1 }, (_, index) => (
              <View
                key={index}
                style={variant === "metric" ? s.metric : s.card}
              >
                <View
                  style={[
                    s.bar,
                    {
                      width: variant === "metric" ? "72%" : "38%",
                      height: variant === "metric" ? 18 : 12,
                    },
                  ]}
                />
                <View
                  style={[
                    s.bar,
                    { width: variant === "metric" ? "58%" : "78%" },
                  ]}
                />
              </View>
            ))
          )}
        </View>
      ) : (
        children
      )}
    </Animated.View>
  );
}

function ChartPlaceholder() {
  return (
    <View style={{ gap: 12, paddingTop: 14 }}>
      <View style={[s.bar, { width: "32%" }]} />
      <View style={[s.bar, { width: "45%", height: 24 }]} />
      <View style={[s.bar, { height: 112, opacity: 0.55 }]} />
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    backgroundColor: c.background,
    borderRadius: 12,
    padding: 12,
    height: 68,
    justifyContent: "space-evenly",
  },
  metric: { height: 51, justifyContent: "space-around" },
  bar: { height: 10, borderRadius: 5, backgroundColor: c.tileEdge },
});
