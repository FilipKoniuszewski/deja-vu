import { useEffect, useRef } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { colors as c } from "../colors";
import { workoutDuration, zoneDuration } from "./formatWorkout";
import { timeInZones, type Boundaries, type Interval } from "./zones";

export const zoneColors = [
  "#D99C90",
  "#FFB173",
  c.accentText,
  "#FF613E",
  "#FF424F",
] as const;

export function ZoneDistribution({
  intervals,
  zones,
  coverage,
}: {
  intervals: Interval[];
  zones: Boundaries;
  coverage: number;
}) {
  const progress = useRef(new Animated.Value(0)).current;
  const { width, fontScale } = useWindowDimensions();
  const stacked = (width - 44) / fontScale < 310;
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => true)
      .then((reduced) => {
        if (!active) return;
        if (reduced) {
          progress.setValue(1);
          return;
        }
        Animated.timing(progress, {
          toValue: 1,
          duration: 480,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      });
    return () => {
      active = false;
      progress.stopAnimation();
    };
  }, [progress]);

  const totals = timeInZones(intervals, zones);
  return (
    <View style={s.list}>
      {[4, 3, 2, 1, 0].map((i) => {
        const ms = totals[i];
        const share = ms / coverage;
        const percent =
          share > 0 && share < 0.01 ? "<1%" : Math.round(share * 100) + "%";
        const range =
          i === 0
            ? "< " + zones[0]
            : i === 4
              ? zones[3] + "+"
              : zones[i - 1] + "–" + (zones[i] - 1);
        const bar = (
          <View style={[s.track, !stacked && s.inline]}>
            {ms > 0 && (
              <Animated.View
                style={[
                  s.fill,
                  {
                    width: `${share * 100}%`,
                    backgroundColor: zoneColors[i],
                    transform: [{ scaleX: progress }],
                  },
                ]}
              />
            )}
          </View>
        );
        return (
          <View
            key={i}
            style={s.zone}
            accessible
            accessibilityLabel={`Zone ${i + 1}, ${range} bpm, ${percent}, ${workoutDuration(Math.round(ms / 1000))}`}
          >
            <View style={s.row}>
              <View style={[s.label, !stacked && s.fixed]}>
                <Text style={[s.name, { color: zoneColors[i] }]}>Z{i + 1}</Text>
                <Text style={s.range}>{range} bpm</Text>
              </View>
              {!stacked && bar}
              <Text style={[s.percent, !stacked && { width: 44 }]}>
                {percent}
              </Text>
              <Text
                style={[
                  s.duration,
                  !stacked && { width: 68 },
                  ms === 0 && { color: c.steel },
                ]}
              >
                {zoneDuration(ms)}
              </Text>
            </View>
            {stacked && bar}
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  list: { gap: 18, paddingVertical: 6 },
  zone: { gap: 7 },
  row: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  label: { gap: 3, flexGrow: 1 },
  fixed: { width: 80, flexGrow: 0 },
  name: { fontSize: 15, fontWeight: "700" },
  range: { fontSize: 12, color: c.muted, fontVariant: ["tabular-nums"] },
  track: {
    height: 12,
    borderRadius: 4,
    backgroundColor: "#202B39",
    overflow: "hidden",
  },
  inline: { flex: 1 },
  fill: {
    height: "100%",
    minWidth: 2,
    borderRadius: 4,
    transformOrigin: "left center",
  },
  percent: {
    fontSize: 13,
    color: c.muted,
    textAlign: "right",
    fontVariant: ["tabular-nums"],
  },
  duration: {
    fontSize: 14,
    fontWeight: "600",
    color: c.text,
    textAlign: "right",
    fontVariant: ["tabular-nums"],
  },
});
