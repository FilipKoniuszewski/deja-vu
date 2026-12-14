import { baselineDays } from "./baseline";
import { useRef, useState, useEffect, useMemo } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { colors as c } from "../colors";
import { shiftDay } from "./dayNavigation";
import {
  plot,
  movingMean,
  trendPoints,
  spans,
  type Span,
  type TrendDay,
} from "./trends";
type Props = {
  days: TrendDay[];
  selected: number;
  width: number;
  onSelect: (date: number) => void;
};
type Points = ReturnType<typeof trendPoints>;
type ChartProps = {
  days: Points;
  current: number;
  width: number;
  onSelect: (date: number) => void;
  span: Span;
  metric: "hrv" | "resting";
};
const tickLabel = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  day: "numeric",
});
const dateLabel = new Intl.DateTimeFormat("en-GB", {
  year: "numeric",
  day: "numeric",
  month: "short",
});
const height = 72;
const padding = 12;

function Chart({ days, current, width, onSelect, metric, span }: ChartProps) {
  const origin = useRef({ x: 0, y: 0 });
  const isHrv = metric === "hrv";
  const label = isHrv ? "HRV" : "Resting HR";
  const color = isHrv ? c.easier : c.accentText;
  const unit = isHrv ? "ms" : "bpm";
  const day = days[current];
  const value = day[metric];
  const values = useMemo(() => days.map((d) => d[metric]), [days, metric]);
  const { chart, smooth, reference } = useMemo(() => {
    const averages = days.map((d) => d.baseline[metric]);
    const domain = [...values, ...averages];
    const draw = (series: (number | null)[]) =>
      plot(series, width, height, isHrv ? 20 : 10, domain);
    return {
      chart: draw(values),
      smooth: span === 90 ? draw(movingMean(values)) : null,
      reference: draw(averages),
    };
  }, [days, metric, values, width, isHrv, span]);
  const average = day.baseline[metric];
  const detail =
    span === 365
      ? (isHrv ? day.hrvDays : day.restingDays) + " of " + day.length + " days"
      : isHrv
        ? day.count +
          " " +
          (day.count === 1 ? "sample" : "samples") +
          (day.partial ? " · Partial" : "")
        : day.date === new Date().setHours(0, 0, 0, 0)
          ? "So far today"
          : "Daily reading";
  function selectAt(x: number) {
    const i = Math.min(
      days.length - 1,
      Math.max(0, Math.floor((x / width) * days.length)),
    );
    if (i !== current) onSelect(days[i].date);
  }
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
      {chart && reference && (
        <Text style={s.note}>
          <Text style={{ color: c.improved }}>━ </Text> 28D avg ·{" "}
          {average === null ? "—" : Math.round(average * 10) / 10 + " " + unit}
        </Text>
      )}
      {chart ? (
        <View>
          <Pressable
            style={{ height: height + 2 * padding }}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={label + " trend"}
            accessibilityValue={{
              min: 1,
              max: days.length,
              now: current + 1,
              text:
                dateLabel.format(day.date) +
                ", " +
                (value === null ? "No reading" : value + " " + unit),
            }}
            accessibilityActions={[
              { name: "increment" },
              { name: "decrement" },
            ]}
            onAccessibilityAction={({ nativeEvent }) =>
              onSelect(
                days[
                  Math.max(
                    0,
                    Math.min(
                      days.length - 1,
                      current +
                        (nativeEvent.actionName === "increment" ? 1 : -1),
                    ),
                  )
                ].date,
              )
            }
            onPress={(e) => selectAt(e.nativeEvent.locationX)}
            onTouchStart={({ nativeEvent: e }) => {
              origin.current = { x: e.pageX, y: e.pageY };
            }}
            onTouchMove={({ nativeEvent: e }) => {
              if (
                Math.abs(e.pageX - origin.current.x) >
                Math.max(5, Math.abs(e.pageY - origin.current.y))
              )
                selectAt(e.locationX);
            }}
          >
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
              {[chart, smooth, reference].map((path, line) =>
                path?.segments.map((seg) => (
                  <View
                    key={line + "-" + seg.index}
                    style={{
                      position: "absolute",
                      height: line === 2 ? 1.5 : line ? 2.5 : 2,
                      opacity:
                        line === 2 ? 0.76 : span === 90 && !line ? 0.34 : 1,
                      backgroundColor: line === 2 ? c.improved : color,
                      width: seg.width,
                      top: seg.top,
                      left: seg.left,
                      transform: [{ rotate: seg.angle + "rad" }],
                    }}
                  />
                )),
              )}
              {chart.points.map((point, i) => {
                if (!point) return null;
                const radius =
                  current === i ? 7 : span === 7 ? 4 : span === 30 ? 2.5 : 1.5;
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
          </Pressable>
          <View style={s.axis}>
            {(span === 7
              ? days
              : [
                  days[0],
                  days[Math.floor(days.length / 2)],
                  days[days.length - 1],
                ]
            ).map((d) => (
              <Text
                key={d.date}
                style={[
                  s.tick,
                  span === 7 && { flex: 1, textAlign: "center" },
                  d.date === day.date && { color, fontWeight: "700" },
                ]}
              >
                {span === 7
                  ? new Date(d.date).getDate()
                  : tickLabel.format(d === days[0] ? d.start : d.date)}
              </Text>
            ))}
          </View>
        </View>
      ) : (
        <Text style={s.note}>No readings in this range</Text>
      )}
    </View>
  );
}

export function WeeklyTrends({ days, selected, width, onSelect }: Props) {
  const [span, setSpan] = useState<Span>(7);
  const [extra, setExtra] = useState<{
    base: TrendDay[];
    items: TrendDay[];
  } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const need = span + baselineDays - days.length;
  const available = extra?.base === days ? extra.items.length : 0;
  const loading = available < need;
  useEffect(() => {
    setFailed(false);
    if (!loading) return;
    let active = true;
    import("./readHealth")
      .then(({ readTrendHistory }) => readTrendHistory(days[0].date, need))
      .then((items) => {
        if (active) setExtra({ base: days, items });
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [days, need, loading, attempt]);
  const points = useMemo(
    () =>
      trendPoints(
        need > 0 && extra?.base === days
          ? [...extra.items.slice(-need), ...days]
          : days,
        span === 365,
        baselineDays,
      ),
    [days, extra, need, span],
  );
  const idx = points.findIndex(
    (d) => d.start <= selected && selected <= d.date,
  );
  const current = idx < 0 ? points.length - 1 : idx;
  const day = points[current];
  const props = { days: points, current, width, onSelect, span };
  return (
    <>
      <View style={s.axis}>
        {spans.map((n) => (
          <Pressable
            key={n}
            accessibilityRole="tab"
            accessibilityState={{ selected: n === span }}
            style={[
              s.range,
              n === span && { backgroundColor: c.secondaryAction },
            ]}
            onPress={() => {
              if (selected < shiftDay(days[days.length - 1].date, 1 - n))
                onSelect(days[days.length - 1].date);
              setSpan(n);
            }}
          >
            <Text style={s.name}>{n === 365 ? "1Y" : n + "D"}</Text>
          </Pressable>
        ))}
      </View>
      {loading ? (
        <View style={{ minHeight: 450 }}>
          {failed ? (
            <Pressable
              style={s.range}
              onPress={() => retry(attempt + 1)}
              accessibilityRole="button"
            >
              <Text style={s.note}>Couldn’t load trends. Tap to retry.</Text>
            </Pressable>
          ) : (
            <Text style={s.note}>Loading heart history…</Text>
          )}
        </View>
      ) : (
        <>
          <Text accessibilityRole="header" style={s.date}>
            {span === 365 ? tickLabel.format(day.start) + " – " : ""}
            {dateLabel.format(day.date)}
          </Text>
          {span === 90 && (
            <Text style={s.note}>
              Daily readings · Bold line shows a 7-day mean
            </Text>
          )}
          {span === 365 && (
            <Text style={s.note}>Weekly averages · Monday to Sunday</Text>
          )}
          <Chart {...props} metric="hrv" />
          <Chart {...props} metric="resting" />
        </>
      )}
    </>
  );
}
const s = StyleSheet.create({
  axis: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 3,
  },
  range: {
    minHeight: 44,
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
  },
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
  tick: { fontSize: 12, fontVariant: ["tabular-nums"], color: c.muted },
  grid: {
    position: "absolute",
    width: "100%",
    height: 1,
    backgroundColor: c.tileEdge,
  },
  guide: { position: "absolute", width: 1, height, opacity: 0.55 },
});
