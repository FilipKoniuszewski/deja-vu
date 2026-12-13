import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { colors as c } from "../colors";
import { plot } from "./trends";

type Day = {
  date: number;
  hrv: number | null;
  resting: number | null;
  count: number;
  partial: boolean;
};
type Props = {
  days: Day[];
  current: number;
  width: number;
  onSelect: (date: number) => void;
};
const dateLabel = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
});
const height = 72;
const padding = 12;

function Chart({
  days,
  current,
  width,
  onSelect,
  metric,
}: Props & { metric: "hrv" | "resting" }) {
  const isHrv = metric === "hrv";
  const label = isHrv ? "HRV" : "Resting HR";
  const color = isHrv ? c.easier : c.accentText;
  const unit = isHrv ? "ms" : "bpm";
  const day = days[current];
  const value = day[metric];
  const chart = plot(
    days.map((d) => d[metric]),
    width,
    height,
    isHrv ? 20 : 10,
  );
  const detail = isHrv
    ? [
        day.count + " " + (day.count === 1 ? "sample" : "samples"),
        day.partial ? "Partial" : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : current === days.length - 1
      ? "So far today"
      : "Daily reading";
  return (
    <View style={s.card}>
      <View style={s.line}>
        <View style={s.heading}>
          <Image
            accessible={false}
            style={[s.icon, { tintColor: color }]}
            source={
              isHrv
                ? require("../../assets/icons/variability.png")
                : require("../../assets/icons/heart.png")
            }
          />
          <Text style={s.name}>{label}</Text>
        </View>
        {chart && (
          <Text style={s.note}>
            Range{" "}
            {chart.low === chart.high
              ? chart.low
              : chart.low + "–" + chart.high}{" "}
            {unit}
          </Text>
        )}
      </View>
      <View style={s.line}>
        <Text style={[s.value, { color }]}>
          {value === null ? "—" : value + " " + unit}
        </Text>
        <Text style={s.note}>{value === null ? "No reading" : detail}</Text>
      </View>
      {chart ? (
        <View style={s.plot}>
          <View
            pointerEvents="none"
            style={{ position: "absolute", top: padding, width, height }}
          >
            {[0, height / 2, height].map((y) => (
              <View key={y} style={[s.grid, { top: y }]} />
            ))}
            <View
              style={[
                s.guide,
                {
                  left: ((current + 0.5) * width) / days.length,
                  backgroundColor: color,
                },
              ]}
            />
            {chart.segments.map((seg) => (
              <View
                key={seg.index}
                style={{
                  position: "absolute",
                  height: 2,
                  backgroundColor: color,
                  width: seg.width,
                  top: seg.top,
                  left: seg.left,
                  transform: [{ rotate: seg.angle + "rad" }],
                }}
              />
            ))}
            {chart.points.map((point, i) => {
              if (!point) return null;
              const radius = current === i ? 7 : 4;
              return (
                <View
                  key={i}
                  style={{
                    position: "absolute",
                    left: point.x - radius,
                    top: point.y - radius,
                    width: 2 * radius,
                    height: 2 * radius,
                    borderRadius: radius,
                    backgroundColor: current === i ? c.panel : color,
                    borderWidth: current === i ? 3 : 1,
                    borderColor: current === i ? color : c.panel,
                  }}
                />
              );
            })}
          </View>
          {days.map((d, i) => (
            <Pressable
              key={d.date}
              style={s.column}
              accessibilityRole="button"
              accessibilityState={{ selected: current === i }}
              accessibilityLabel={
                dateLabel.format(d.date) +
                ", " +
                label +
                ", " +
                (d[metric] === null ? "No reading" : d[metric] + " " + unit)
              }
              onPress={() => onSelect(d.date)}
            >
              <Text
                style={[s.tick, i === current && { color, fontWeight: "700" }]}
              >
                {new Date(d.date).getDate()}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <Text style={s.note}>No readings this week</Text>
      )}
    </View>
  );
}

export function WeeklyTrends(props: Props) {
  return (
    <>
      <Text accessibilityRole="header" style={s.date}>
        {dateLabel.format(props.days[props.current].date)}
      </Text>
      <Chart {...props} metric="hrv" />
      <Chart {...props} metric="resting" />
    </>
  );
}
const s = StyleSheet.create({
  date: { fontSize: 18, fontWeight: "700", color: c.text },
  card: { borderTopWidth: 1, borderColor: c.tileEdge, paddingTop: 14, gap: 6 },
  line: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 6,
  },
  heading: { flexDirection: "row", alignItems: "center", gap: 6 },
  icon: { height: 18, width: 18 },
  name: { fontSize: 14, fontWeight: "600", color: c.text },
  value: { fontSize: 24, fontWeight: "700", fontVariant: ["tabular-nums"] },
  note: { fontSize: 13, color: c.muted },
  plot: { flexDirection: "row", paddingTop: 0 },
  column: {
    flex: 1,
    paddingTop: height + 2 * padding,
    alignItems: "center",
    paddingBottom: 5,
  },
  tick: { fontSize: 12, fontVariant: ["tabular-nums"], color: c.muted },
  grid: {
    position: "absolute",
    width: "100%",
    height: 1,
    backgroundColor: c.tileEdge,
  },
  guide: { position: "absolute", width: 1, height, opacity: 0.55 },
});
