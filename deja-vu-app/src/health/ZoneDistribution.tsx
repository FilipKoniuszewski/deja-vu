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
import { estimateIntensity, intensityIssue, type Policy } from "./intensity";
import { timeInZones, type Boundaries, type Interval } from "./zones";

export const zoneColors = [
  "#D99C90",
  "#FFB173",
  c.accentText,
  "#FF613E",
  "#FF424F",
] as const;

/** Time in each heart rate zone for one workout, with intensity and load. Below the policy's minimum coverage it shows the coverage instead of zones. Percentages use covered time as the denominator. */
/** Compact time-in-zones bar for a workout card. Hidden without zone time. */
export function ZoneBar({ totals }: { totals: readonly number[] | undefined }) {
  const total = totals?.reduce((a, b) => a + b, 0) ?? 0;
  if (!totals || total <= 0) return null;
  const label =
    "Time in heart rate zones: " +
    totals
      .flatMap((ms, i) =>
        ms > 0
          ? ["zone " + (i + 1) + ", " + workoutDuration(Math.round(ms / 1000))]
          : [],
      )
      .join("; ");
  return (
    <View accessible accessibilityLabel={label} style={s.compactBar}>
      {totals.map((ms, i) =>
        ms > 0 ? (
          <View
            key={i}
            style={{ flex: ms / total, backgroundColor: zoneColors[i] }}
          />
        ) : null,
      )}
    </View>
  );
}

export function ZoneDistribution({
  seconds,
  policy,
  intervals,
  zones,
  coverage,
}: {
  seconds: number;
  policy: Policy;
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
  const intensity = estimateIntensity(totals, seconds, policy);
  const covered = Math.min(100, Math.floor(coverage / (seconds * 10)));
  // Shares of a small covered part would misstate the whole workout.
  if (intensityIssue(totals, seconds, policy) === "coverage")
    return (
      <View style={s.list}>
        <Text style={s.detail}>
          Zones, HR intensity and training load need at least{" "}
          {Math.round(policy.minimum * 100)}% heart rate coverage. This workout
          has {covered}%.
        </Text>
      </View>
    );
  return (
    <View style={s.list}>
      {intensity ? (
        <View style={s.summary}>
          <View style={s.summaryLine}>
            <Text style={s.caption}>HR INTENSITY</Text>
            <Text style={[s.level, { color: zoneColors[intensity.index] }]}>
              {intensity.label}
            </Text>
          </View>
          <View style={s.summaryLine}>
            <Text style={s.detail}>Avg zone {intensity.mean.toFixed(2)}</Text>
            <Text style={s.detail}>
              {zoneDuration(intensity.highTime)} in Z4–Z5
            </Text>
          </View>
          <Text style={s.detail}>
            Confidence · {intensity.confidence} · {covered}% HR coverage
          </Text>
          <View style={[s.summaryLine, s.load]}>
            <Text style={s.caption}>TRAINING LOAD</Text>
            <Text style={[s.level, { color: c.text }]}>
              {formatPoints(intensity.load.points)} pts
            </Text>
          </View>
        </View>
      ) : (
        <Text style={s.detail}>
          HR intensity and training load unavailable. Estimates require
          consistent timing and at least {Math.round(policy.minimum * 100)}%
          coverage.
        </Text>
      )}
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

function formatPoints(points: number) {
  return points > 0 && points < 0.1
    ? "<0.1"
    : String(Math.round(points * 10) / 10);
}

const s = StyleSheet.create({
  compactBar: {
    flexDirection: "row",
    height: 6,
    gap: 2,
    borderRadius: 3,
    overflow: "hidden",
    marginVertical: 4,
  },
  load: {
    borderTopColor: c.tileEdge,
    borderTopWidth: 1,
    marginTop: 4,
    paddingTop: 12,
  },
  summary: { backgroundColor: c.panel, borderRadius: 14, padding: 14, gap: 8 },
  summaryLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 6,
  },
  caption: {
    fontSize: 11,
    color: c.muted,
    fontWeight: "700",
    letterSpacing: 1,
  },
  level: { fontSize: 17, fontWeight: "700" },
  detail: { fontSize: 13, color: c.muted, fontVariant: ["tabular-nums"] },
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
