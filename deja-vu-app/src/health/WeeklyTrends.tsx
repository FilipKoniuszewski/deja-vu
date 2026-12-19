import { Skeleton } from "../Skeleton";
import { baselineDays } from "./baseline";
import { useRef, useState, useEffect, useMemo } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { colors as c } from "../colors";
import { shiftDay } from "./dayNavigation";
import { plot, trendPoints, spans, type Span, type TrendDay } from "./trends";
type Props = {
  days: TrendDay[];
  /** Daily's day when Trends opens. Chart selection stays in Trends. */
  initial: number;
  width: number;
};
type Points = ReturnType<typeof trendPoints>;
type ChartProps = {
  days: Points;
  current: number;
  width: number;
  onSelect: (date: number) => void;
  span: Span;
  metric: "hrv" | "resting" | "vo2";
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
  const fitness = metric === "vo2";
  const label = fitness ? "VO₂ max" : isHrv ? "HRV" : "Resting HR";
  const color = fitness ? c.fitness : isHrv ? c.easier : c.accentText;
  const unit = fitness ? "mL/kg/min" : isHrv ? "ms" : "bpm";
  const day = days[current];
  const value = day[metric];
  const previous =
    fitness && value === null && span !== 365 ? day.lastFitness : null;
  const display = previous
    ? previous.value.toFixed(1) + " " + unit
    : value === null
      ? "—"
      : (fitness ? value.toFixed(1) : value) + " " + unit;
  const lastLabel = previous
    ? "Last · " + dateLabel.format(previous.date)
    : null;
  const values = useMemo(() => days.map((d) => d[metric]), [days, metric]);
  const { chart, reference } = useMemo(() => {
    const averages =
      metric === "vo2" ? [] : days.map((d) => d.baseline[metric]);
    const domain = [...values, ...averages];
    const draw = (series: (number | null)[]) =>
      plot(series, width, height, fitness ? 4 : isHrv ? 20 : 10, domain, {
        connectGaps: fitness,
      });
    return {
      chart: draw(values),
      reference: fitness ? null : draw(averages),
    };
  }, [days, metric, values, width, isHrv, fitness]);
  const average = metric === "vo2" ? null : day.baseline[metric];
  const detail =
    span === 365
      ? (fitness ? day.vo2Days : isHrv ? day.hrvDays : day.restingDays) +
        " of " +
        day.length +
        " days"
      : isHrv
        ? day.partial
          ? "Partial"
          : null
        : !fitness && day.date === new Date().setHours(0, 0, 0, 0)
          ? "So far today"
          : null;
  function selectAt(x: number) {
    if (!Number.isFinite(x) || width <= 0) return;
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
          {fitness ? (
            <Text style={{ color, fontSize: 18, fontWeight: "700" }}>↗</Text>
          ) : (
            <Image
              accessible={false}
              style={[s.icon, { tintColor: color }]}
              source={
                isHrv
                  ? require("../../assets/icons/variability.png")
                  : require("../../assets/icons/heart.png")
              }
            />
          )}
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
        <Text style={[s.value, { color }]}>{display}</Text>
        {(value === null || detail) && (
          <Text style={s.note}>
            {lastLabel ?? (value === null ? "No reading" : detail)}
          </Text>
        )}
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
                (lastLabel
                  ? lastLabel + ", " + display
                  : value === null
                    ? "No reading"
                    : display),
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
            onPress={({ nativeEvent }) => {
              // Web clicks use offsetX. The chart drawing ignores pointer events.
              const event = nativeEvent as typeof nativeEvent & {
                offsetX?: number;
              };
              selectAt(event.locationX ?? event.offsetX);
            }}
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
              {[chart, reference].map((path, line) =>
                path?.segments.map((seg) => (
                  <View
                    key={line + "-" + seg.index}
                    style={{
                      position: "absolute",
                      height: line ? 1.5 : 2,
                      opacity: line ? 0.76 : 1,
                      backgroundColor: line ? c.improved : color,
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
                  current === i
                    ? 7
                    : fitness
                      ? span === 7
                        ? 4
                        : 3
                      : span === 7
                        ? 4
                        : span === 30
                          ? 2.5
                          : 1.5;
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
                      borderWidth:
                        current === i ? 3 : span === 90 && !fitness ? 0 : 1,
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

export function WeeklyTrends({ days, initial, width }: Props) {
  const [selected, setSelected] = useState(initial);
  const [span, setSpan] = useState<Span>(7);
  const [extra, setExtra] = useState<{
    base: TrendDay[];
    items: TrendDay[];
  } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const [fitness, setFitness] = useState<{
    base: TrendDay[];
    values: Map<number, number> | null;
  }>();
  const [fitnessAttempt, retryFitness] = useState(0);
  useEffect(() => {
    let active = true;
    const end = shiftDay(days[days.length - 1].date, 1);
    import("./readHealth")
      .then(({ readCardioFitness }) =>
        readCardioFitness(shiftDay(end, -365), Math.min(end, Date.now() + 1)),
      )
      .then((values) => {
        if (active) setFitness({ base: days, values });
      })
      .catch(() => {
        if (active) setFitness({ base: days, values: null });
      });
    return () => {
      active = false;
    };
  }, [days, fitnessAttempt]);
  const estimates = fitness?.base === days ? fitness.values : undefined;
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
        estimates ?? undefined,
      ),
    [days, extra, need, span, estimates],
  );
  const idx = points.findIndex(
    (d) => d.start <= selected && selected <= d.date,
  );
  const current = idx < 0 ? points.length - 1 : idx;
  return (
    <TrendsView
      points={points}
      current={current}
      width={width}
      onSelect={setSelected}
      span={span}
      onSpan={(n) => {
        if (selected < shiftDay(days[days.length - 1].date, 1 - n))
          setSelected(days[days.length - 1].date);
        setSpan(n);
      }}
      history={loading ? (failed ? "failed" : "loading") : "ready"}
      onRetry={() => retry(attempt + 1)}
      fitness={
        estimates === undefined
          ? "loading"
          : estimates === null
            ? "failed"
            : "ready"
      }
      onRetryFitness={() => {
        setFitness(undefined);
        retryFitness((v) => v + 1);
      }}
    />
  );
}

type Read = "loading" | "failed" | "ready";

/** HRV, resting HR and VO₂ max charts with range tabs for the selected date. */
export function TrendsView({
  points,
  current,
  width,
  onSelect,
  span,
  onSpan,
  history,
  onRetry,
  fitness,
  onRetryFitness,
}: {
  /** Daily points, or Monday-to-Sunday averages for the one-year range. */
  points: Points;
  /** Index of the selected point. */
  current: number;
  width: number;
  onSelect: (date: number) => void;
  span: Span;
  onSpan: (span: Span) => void;
  /** Older days needed for the range and its baseline. */
  history: Read;
  onRetry: () => void;
  /** VO₂ max estimates read separately for the past year. */
  fitness: Read;
  onRetryFitness: () => void;
}) {
  const day = points[current];
  const props = { days: points, current, width, onSelect, span };
  const loading = history !== "ready";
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
            onPress={() => onSpan(n)}
          >
            <Text style={s.name}>{n === 365 ? "1Y" : n + "D"}</Text>
          </Pressable>
        ))}
      </View>
      {history === "failed" ? (
        <Pressable style={s.range} onPress={onRetry} accessibilityRole="button">
          <Text style={s.note}>Couldn’t load trends. Tap to retry.</Text>
        </Pressable>
      ) : (
        <Skeleton
          variant="trends"
          loading={loading}
          label="Loading heart history"
        >
          {loading ? null : (
            <>
              <Text accessibilityRole="header" style={s.date}>
                {span === 365 ? tickLabel.format(day.start) + " – " : ""}
                {dateLabel.format(day.date)}
              </Text>
              {span === 365 && (
                <Text style={s.note}>Weekly averages · Monday to Sunday</Text>
              )}
              <Chart {...props} metric="hrv" />
              <Chart {...props} metric="resting" />
              <Skeleton
                loading={fitness === "loading"}
                variant="chart"
                label="Loading VO₂ max"
              >
                {fitness === "failed" ? (
                  <Pressable
                    style={s.range}
                    accessibilityRole="button"
                    onPress={onRetryFitness}
                  >
                    <Text style={s.note}>
                      Couldn’t load VO₂ max. Tap to retry.
                    </Text>
                  </Pressable>
                ) : (
                  <Chart {...props} metric="vo2" />
                )}
              </Skeleton>
            </>
          )}
        </Skeleton>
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
