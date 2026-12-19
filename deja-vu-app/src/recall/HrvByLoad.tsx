import { Chevron } from "../Chevron";
import { BaselineComparison } from "./BaselineComparison";
import { baselineDetail } from "./baselineContext";
import { useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Skeleton } from "../Skeleton";
import { colors as c, loadColors } from "../colors";
import type { DailyPreview } from "./dailyReport";
import { morningDate } from "./morningDifferences";
import { loadDate, loadPercentages, pairedChange } from "./loadDisplay";
import { useReportMotion } from "./ReportControls";

type Groups = NonNullable<DailyPreview["byLoad"]>;
type Group = Groups[number];
const labels = {
  "Low load": "Low",
  "Typical load": "Typical",
  "High load": "High",
  "No workouts found": "No recorded workout",
} as const;

function Dates({
  group,
  stacked,
  showChange,
}: {
  group: Group;
  stacked: boolean;
  showChange: boolean;
}) {
  const [selected, select] = useState<number>();
  const animate = useReportMotion();
  const year = new Date().getFullYear();
  const allEstimated = group.pairs.every((p) => p.estimated);
  return (
    <View style={s.detail}>
      <View style={[s.averages, stacked && s.stack]}>
        <View style={s.metric}>
          <Text style={s.note}>Starting HRV</Text>
          <Text style={s.value}>{group.startingHrv} ms</Text>
        </View>
        <View style={[s.metric, !stacked && s.end]}>
          <Text style={s.note}>Next morning</Text>
          <Text style={s.value}>{group.nextHrv} ms</Text>
        </View>
      </View>
      {showChange && (
        <View style={[s.row, { gap: 8, marginBottom: 14, flexWrap: "wrap" }]}>
          <Text style={s.note}>Average HRV change</Text>
          <Text style={s.delta}>{group.value.replace("-", "−")}</Text>
        </View>
      )}
      <BaselineComparison rows={group.pairs} horizon={1} />
      {!stacked && (
        <View style={[s.row, s.columns]}>
          <Text style={[s.note, s.grow]}>Date</Text>
          <Text style={[s.note, s.readings]}>HRV (ms)</Text>
          <Text style={[s.note, s.change]}>Change</Text>
        </View>
      )}
      {group.pairs.map(
        ({
          date,
          followUp,
          before,
          after,
          estimated,
          relativeHrv,
          previousWeek,
        }) => {
          const open = selected === date;
          const delta = pairedChange(before, after);
          const full =
            morningDate.format(date) + " → " + morningDate.format(followUp);
          const context = [
            relativeHrv && baselineDetail(relativeHrv),
            previousWeek != null &&
              "Previous 7 days · " + Math.round(previousWeek) + " load pts",
          ]
            .filter(Boolean)
            .join("\n");
          return (
            <Pressable
              key={date}
              style={({ pressed }) => [s.pair, pressed && s.pressed]}
              accessibilityRole="button"
              accessibilityLabel={
                full +
                ", HRV " +
                before +
                " to " +
                after +
                " milliseconds, change " +
                delta +
                " milliseconds" +
                (estimated ? ", estimated load" : "") +
                (open && context ? ", " + context : "")
              }
              accessibilityState={{ expanded: open }}
              accessibilityHint={open ? "Hide full dates" : "Show full dates"}
              onPress={() => {
                animate();
                select(open ? undefined : date);
              }}
            >
              <View style={[s.row, stacked && s.wrap]}>
                <Text style={[s.cell, !stacked && s.grow]}>
                  {loadDate(date, year)}
                </Text>
                <Text style={[s.cell, !stacked && s.readings]}>
                  {before} → {after}
                  {stacked ? " ms" : ""}
                </Text>
                <Text style={[s.delta, !stacked && s.change]}>
                  {delta}
                  {stacked ? " ms" : ""}
                </Text>
              </View>
              {estimated && !allEstimated && (
                <Text style={s.note}>Estimated load</Text>
              )}
              {open && (
                <Text style={s.note}>
                  {full}
                  {context ? "\n" + context : ""}
                </Text>
              )}
            </Pressable>
          );
        },
      )}
      {allEstimated && (
        <Text style={s.estimate}>
          Estimates on all {group.pairs.length} days
        </Text>
      )}
    </View>
  );
}

export function HrvByLoadSkeleton() {
  const { fontScale } = useWindowDimensions();
  return (
    <View style={s.section}>
      <View style={[s.toggle, { justifyContent: "center" }]}>
        <View
          style={{
            minHeight: s.title.lineHeight * fontScale,
            justifyContent: "center",
          }}
        >
          <Skeleton loading variant="title" label="Comparing HRV by load">
            {null}
          </Skeleton>
        </View>
      </View>
    </View>
  );
}

export function HrvByLoad({
  groups,
  initiallyOpen = false,
}: {
  groups: Groups;
  initiallyOpen?: boolean;
}) {
  const [open, toggle] = useState(initiallyOpen);
  const [info, showInfo] = useState(false);
  const [selected, select] = useState<Group["name"]>();
  const [width, setWidth] = useState(0);
  const { fontScale } = useWindowDimensions();
  const animate = useReportMotion();
  const stacked = width / fontScale < 266;
  const percentages = loadPercentages(groups);
  const caption = percentages
    ? "Next morning vs. your average"
    : "Average next-morning HRV change";
  const estimates = groups.filter((g) => g.estimated && g.name !== selected);
  return (
    <View
      style={s.section}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      <Pressable
        style={({ pressed }) => [s.row, s.toggle, pressed && s.pressed]}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel="HRV by load"
        onPress={() => {
          animate();
          toggle(!open);
        }}
      >
        <Text style={[s.title, s.grow]}>HRV by load</Text>
        <Chevron expanded={open} />
      </Pressable>
      {open && (
        <View style={{ paddingBottom: 12 }}>
          <Pressable
            style={({ pressed }) => [s.row, s.info, pressed && s.pressed]}
            accessibilityRole="button"
            accessibilityLabel={caption + ". How HRV and load are compared"}
            accessibilityState={{ expanded: info }}
            onPress={() => {
              animate();
              showInfo(!info);
            }}
          >
            <Text style={[s.note, s.grow]}>{caption}</Text>
            <Text style={s.icon}>ⓘ</Text>
          </Pressable>
          {info && (
            <Text style={s.explanation}>
              {percentages
                ? "Each percentage is the average difference between next-morning HRV and your 28-day average before each matched date. Open a group to see the change in milliseconds."
                : "Each group shows the average change from one morning to the next. Some dates lack enough history to compare all groups with your 28-day average."}{" "}
              Load is relative to the previous 6 weeks. Starting HRV can differ
              across groups, so these results cannot isolate the effect of
              training. Days without a recorded workout may still include
              activity.
            </Text>
          )}
          {groups.map((group, index) => {
            const { name, label, pairs, estimated, value } = group;
            const title = labels[name];
            const shown = selected === name;
            const change = percentages?.[index] ?? value.replace("-", "−");
            return (
              <View key={name} style={s.group}>
                <Pressable
                  style={({ pressed }) => [
                    s.row,
                    s.target,
                    pressed && s.pressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: shown }}
                  accessibilityLabel={
                    label +
                    ", " +
                    pairs.length +
                    (percentages
                      ? " days, next morning HRV compared with your previous 28-day average, "
                      : " days, average change ") +
                    change +
                    (estimated ? ", includes estimated loads" : "")
                  }
                  accessibilityHint={
                    shown
                      ? "Hide dates"
                      : "Show average readings and paired dates"
                  }
                  onPress={() => {
                    animate();
                    select(shown ? undefined : name);
                  }}
                >
                  <View style={[s.row, s.grow, stacked && s.stack]}>
                    <View style={[s.label, !stacked && s.grow]}>
                      <View
                        style={[s.dot, { backgroundColor: loadColors[name] }]}
                      />
                      <View style={{ flexShrink: 1, gap: 3 }}>
                        <Text style={s.labelText}>{title}</Text>
                        <Text style={s.note}>{pairs.length} days</Text>
                      </View>
                    </View>
                    <Text style={[s.value, stacked && { marginLeft: 16 }]}>
                      {change}
                    </Text>
                  </View>
                  <Chevron expanded={shown} />
                </Pressable>
                {shown && (
                  <Dates
                    group={group}
                    stacked={stacked}
                    showChange={!!percentages}
                  />
                )}
              </View>
            );
          })}
          {!!estimates.length && (
            <Text style={s.estimate}>
              {estimates.length === groups.length
                ? "Includes estimated loads."
                : "Includes estimated loads for " +
                  estimates.map((g) => labels[g.name]).join(" and ") +
                  "."}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  section: { borderTopWidth: 1, borderColor: c.tileEdge },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  toggle: { minHeight: 56, paddingVertical: 14, gap: 12 },
  target: { minHeight: 64, paddingVertical: 12, gap: 10 },
  pressed: { opacity: 0.6 },
  info: { minHeight: 44, gap: 12, paddingBottom: 8 },
  icon: { fontSize: 18, width: 20, textAlign: "center", color: c.muted },
  grow: { flex: 1 },
  title: { fontSize: 16, lineHeight: 22, color: c.text, fontWeight: "600" },
  note: { fontSize: 13, lineHeight: 18, color: c.muted },
  explanation: {
    fontSize: 14,
    color: c.muted,
    lineHeight: 21,
    marginBottom: 16,
  },
  estimate: {
    fontSize: 13,
    color: c.muted,
    lineHeight: 18,
    paddingVertical: 8,
  },
  group: {
    borderTopColor: c.tileEdge,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  label: { flexDirection: "row", alignItems: "flex-start", gap: 9 },
  labelText: { fontSize: 15, lineHeight: 21, fontWeight: "500", color: c.text },
  dot: { width: 7, height: 7, borderRadius: 4, marginTop: 7 },
  cell: {
    fontSize: 14,
    lineHeight: 21,
    color: c.text,
    fontVariant: ["tabular-nums"],
  },
  value: {
    fontSize: 16,
    lineHeight: 22,
    color: c.text,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  delta: {
    fontSize: 14,
    color: c.text,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  change: { width: "24%", textAlign: "right" },
  readings: { width: "35%", textAlign: "right" },
  detail: {
    backgroundColor: "rgba(255,255,255,0.03)",
    marginHorizontal: -8,
    paddingHorizontal: 8,
    borderRadius: 10,
    paddingBottom: 6,
    marginBottom: 12,
  },
  averages: {
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between",
    paddingVertical: 16,
  },
  metric: { gap: 6, flexShrink: 1 },
  end: { alignItems: "flex-end" },
  columns: { paddingVertical: 8 },
  pair: {
    minHeight: 48,
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: c.tileEdge,
  },
  stack: { flexDirection: "column", alignItems: "flex-start", gap: 8 },
  wrap: { flexWrap: "wrap", columnGap: 12, rowGap: 6 },
});
