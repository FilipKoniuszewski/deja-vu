import { Skeleton } from "../Skeleton";
import { Chevron } from "../Chevron";
import {
  dailyEnabled,
  enableDaily,
  shouldAdvanceDaily,
  refreshLabel,
} from "./dailyStartup";
import { useReducedMotion } from "../useReducedMotion";
import { useToday } from "../useToday";
import { RecentLoadRow, useRecentLoad } from "./RecentLoadRow";
import type { RecentLoad } from "./recentLoad";
import { baselineDays } from "./baseline";
import { overviewComparison } from "./overview";
import type { TrendDay } from "./trends";
import { WorkoutHeart } from "../health/WorkoutHeart";
import { DateNavigator } from "./DateNavigator";

import { WeeklyTrends } from "./WeeklyTrends";
import { clock, workoutDuration, workoutDetails } from "./formatWorkout";
import { SimilarMornings } from "../recall/SimilarMornings";
import { WorkoutCheckIn } from "../checkin/WorkoutCheckIn";
import { MorningCheckIn } from "../checkin/MorningCheckIn";
import { pageAtOffset, workoutIndicator } from "./dayNavigation";
import { colors } from "../colors";
import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Animated,
  AppState,
  Platform,
  Image,
  type ScrollView,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { readHealth } from "./readHealth";
import { healthSupported } from "./support";
import type { Session } from "./workouts";

type Day = NonNullable<Awaited<ReturnType<typeof readHealth>>>["rows"][number];
const supported = healthSupported;
const formatDay = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
});

function Workouts({ sessions }: { sessions: Day["workouts"] }) {
  return (
    <DayWorkouts sessions={sessions}>
      {(item) => (
        <>
          <WorkoutHeart session={item} />
          <WorkoutCheckIn session={item} />
        </>
      )}
    </DayWorkouts>
  );
}

/** Workouts recorded on the selected day. Each session renders its heart rate and check-in below. */
export function DayWorkouts({
  sessions,
  children,
}: {
  /** `null` when workouts could not be read. */
  sessions: Session[] | null;
  children: (session: Session) => React.ReactNode;
}) {
  return (
    <View style={s.training}>
      <Text accessibilityRole="header" style={s.tag}>
        {sessions?.length
          ? sessions.length + (sessions.length === 1 ? " WORKOUT" : " WORKOUTS")
          : "WORKOUTS"}
      </Text>
      {!sessions?.length && (
        <Text style={s.note}>{workoutIndicator(sessions?.length).label}</Text>
      )}
      {sessions?.map((item) => (
        <View key={item.id} style={s.session}>
          <View style={s.line}>
            <Text style={s.label}>
              {clock.format(item.start)} · {item.activity}
            </Text>
            <Text style={s.label}>{workoutDuration(item.seconds)}</Text>
          </View>
          {(item.meters != null || item.cycling) && (
            <Text style={s.note}>{workoutDetails(item, false)}</Text>
          )}
          {children(item)}
        </View>
      ))}
    </View>
  );
}

const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "short" });
const fullDate = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

function DateLabel({
  date,
  selected = false,
}: {
  date: number;
  selected?: boolean;
}) {
  return (
    <>
      <Text
        maxFontSizeMultiplier={1.2}
        style={[s.weekday, selected && s.selectedText]}
      >
        {weekday.format(date).slice(0, 2).toUpperCase()}
      </Text>
      <Text
        maxFontSizeMultiplier={1.3}
        style={[s.number, selected && s.selectedText]}
      >
        {new Date(date).getDate()}
      </Text>
    </>
  );
}

function Week({
  history,
  revision,
  onJump,
  mode,
  setMode,
  busy,
  onTabChange,
  rows,
  selected,
  onSelect,
}: {
  onTabChange: () => void;
  revision: number;
  rows: Day[];
  history: TrendDay[];
  mode: "Daily" | "Trends";
  setMode: (mode: "Daily" | "Trends") => void;
  busy: boolean;
  onJump: (end: number, day: number) => void;
  selected: number | null;
  onSelect: (date: number) => void;
}) {
  const days = useMemo(() => [...rows].reverse(), [rows]);
  const loads = useRecentLoad(days);
  const index = days.findIndex((day) => day.date === selected);
  const current = index < 0 ? days.length - 1 : index;

  const end = days[days.length - 1].date;
  const [width, setWidth] = useState(0);
  return (
    <View
      style={{ gap: 12 }}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
    >
      <View style={s.tabs}>
        {(["Daily", "Trends"] as const).map((tab) => (
          <Pressable
            key={tab}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === tab }}
            onPress={() => {
              if (tab === mode) return;
              onTabChange();
              if (
                tab === "Daily" &&
                selected !== null &&
                selected < days[0].date
              )
                onJump(selected, selected);
              setMode(tab);
            }}
            style={[s.tab, mode === tab && s.selectedTab]}
          >
            <Text style={[s.label, mode !== tab && { color: colors.muted }]}>
              {tab}
            </Text>
          </Pressable>
        ))}
      </View>
      {mode === "Daily" && (
        <DateNavigator
          end={end}
          current={days[current].date}
          busy={busy}
          onJump={onJump}
        />
      )}
      {width > 0 &&
        (mode === "Trends" ? (
          <WeeklyTrends
            days={history}
            selected={selected ?? days[current].date}
            width={width}
            onSelect={onSelect}
          />
        ) : (
          <DayPager
            loads={loads}
            key={String(width) + "-" + revision}
            width={width}
            days={days}
            current={current}
            onSelect={onSelect}
          />
        ))}
    </View>
  );
}

// Remount on width changes so native paging and the initial offset stay aligned.
function DayPager({
  loads,
  days,
  width,
  current,
  onSelect,
}: {
  loads: ReturnType<typeof useRecentLoad>;
  days: Day[];
  width: number;
  current: number;
  onSelect: (date: number) => void;
}) {
  const pager = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const initialOffset = useRef({ x: current * width, y: 0 }).current;
  // react-native-web ignores contentOffset, so Storybook pages start on the selected day.
  useLayoutEffect(() => {
    if (Platform.OS === "web")
      pager.current?.scrollTo({ x: initialOffset.x, animated: false });
  }, [initialOffset]);
  const scrollX = useRef(new Animated.Value(initialOffset.x)).current;
  const trackScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
        useNativeDriver: true,
      }),
    [scrollX],
  );
  const indicators = useMemo(
    () =>
      days.map((_, i) =>
        scrollX.interpolate({
          inputRange: [(i - 1) * width, i * width, (i + 1) * width],
          outputRange: [i === 0 ? 1 : 0, 1, i === days.length - 1 ? 1 : 0],
          extrapolate: "clamp",
        }),
      ),
    [days, scrollX, width],
  );
  const [heights, setHeights] = useState<number[]>([]);
  const target = heights[current];
  const height = useRef(new Animated.Value(0)).current;
  const [measured, setMeasured] = useState(false);
  const reduced = useReducedMotion();
  const lastPage = useRef(current);
  useLayoutEffect(() => {
    if (!target) return;
    const switched = lastPage.current !== current;
    lastPage.current = current;
    // Follow inline reveals directly instead of starting another animation per frame.
    if (!measured || !switched || reduced) {
      height.setValue(target);
      setMeasured(true);
      return;
    }
    const animation = Animated.timing(height, {
      toValue: target,
      duration: 210,
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [target, measured, height, current, reduced]);

  function select(index: number) {
    onSelect(days[index].date);
    pager.current?.scrollTo({ x: index * width, animated: false });
  }
  function settle(x: number) {
    onSelect(days[pageAtOffset(x, width, days.length)].date);
  }
  return (
    <>
      <View style={s.week}>
        {days.map((day, i) => {
          const active = i === current;
          const indicator = workoutIndicator(day.workouts?.length);
          return (
            <Pressable
              key={day.date}
              accessibilityRole="button"
              accessibilityLabel={
                fullDate.format(day.date) + ", " + indicator.label
              }
              accessibilityState={{ selected: active }}
              onPress={() => select(i)}
              style={({ pressed }) => [
                s.dayButton,

                pressed && { opacity: 0.75 },
              ]}
            >
              <DateLabel date={day.date} />
              <Animated.View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  s.active,
                  { opacity: indicators[i] },
                ]}
              >
                <DateLabel date={day.date} selected />
              </Animated.View>
              {indicator.dots > 0 && (
                <View pointerEvents="none" style={s.workoutDots}>
                  {Array.from({ length: indicator.dots }, (_, dot) => (
                    <View
                      key={dot}
                      style={[
                        s.workoutDot,
                        {
                          backgroundColor: active
                            ? colors.background
                            : colors.accentText,
                        },
                      ]}
                    />
                  ))}
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
      <Animated.ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        directionalLockEnabled
        showsHorizontalScrollIndicator={false}
        contentInsetAdjustmentBehavior="never"
        contentOffset={initialOffset}
        style={{ flexGrow: 0, height: measured ? height : undefined }}
        contentContainerStyle={{ alignItems: "flex-start" }}
        scrollEventThrottle={16}
        onScroll={trackScroll}
        onScrollEndDrag={({ nativeEvent }) => {
          if (nativeEvent.targetContentOffset)
            settle(nativeEvent.targetContentOffset.x);
        }}
        onMomentumScrollEnd={({ nativeEvent }) =>
          settle(nativeEvent.contentOffset.x)
        }
      >
        {days.map((day, i) => (
          <View
            key={day.date}
            style={{ width }}
            accessibilityElementsHidden={current !== i}
            importantForAccessibility={
              current === i ? "auto" : "no-hide-descendants"
            }
            onLayout={({ nativeEvent }) => {
              const h = Math.ceil(nativeEvent.layout.height);
              setHeights((prev) => {
                if (prev[i] === h) return prev;
                const next = prev.slice();
                next[i] = h;
                return next;
              });
            }}
          >
            <DayRow
              active={current === i}
              day={day}
              load={loads === null ? null : loads?.get(day.date)}
            />
          </View>
        ))}
      </Animated.ScrollView>
    </>
  );
}

function Comparison({
  comparison,
}: {
  comparison: ReturnType<typeof overviewComparison>;
}) {
  if (!comparison) return null;
  return (
    <Text style={s.average}>
      <Text style={s.change}>{comparison.difference}</Text> vs usual
    </Text>
  );
}

/** Sources and samples behind the selected day, collapsed by default. */
export function DataSources({
  day,
}: {
  day: Pick<
    Day,
    | "source"
    | "hrvSource"
    | "count"
    | "restingSource"
    | "workouts"
    | "intervals"
    | "sleepingSource"
    | "sleepingCount"
    | "hrvReadings"
  >;
}) {
  const [open, setOpen] = useState(false);
  const { source, hrvSource, count, restingSource, workouts } = day;
  const lines = [
    source && "Sleep · " + source,
    ...day.intervals.map(
      ({ start, end }) => clock.format(start) + " – " + clock.format(end),
    ),
    day.sleepingSource &&
      "Sleeping HR · " +
        day.sleepingSource +
        " · " +
        day.sleepingCount +
        (day.sleepingCount === 1 ? " sample" : " samples"),
    hrvSource &&
      "HRV · " +
        hrvSource +
        " · " +
        count +
        (count === 1 ? " sample" : " samples"),
    ...day.hrvReadings.map(
      ({ time, ms }) =>
        clock.format(time) + " · " + Number(ms.toFixed(2)) + " ms",
    ),
    restingSource && "Resting HR · " + restingSource,
    ...(workouts ?? []).map(
      (item) =>
        item.source &&
        clock.format(item.start) + " " + item.activity + " · " + item.source,
    ),
  ].filter(Boolean);
  if (!lines.length) return null;
  return (
    <View style={{ gap: 4 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={{
          minHeight: 44,
          flexDirection: "row",
          gap: 6,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <Text style={[s.note, { flexShrink: 1 }]}>Data sources</Text>
        <Chevron expanded={open} />
      </Pressable>
      {open &&
        lines.map((line, i) => (
          <Text key={i} style={s.note}>
            {line}
          </Text>
        ))}
    </View>
  );
}

/** Sleep, HRV and resting HR for one day, with the previous averages on demand. */
export function DayMetrics({
  day,
}: {
  day: Pick<
    Day,
    "date" | "minutes" | "hrv" | "resting" | "partial" | "sleeping" | "baseline"
  >;
}) {
  const { date, minutes, hrv, resting, partial } = day;
  const [showAverages, setShowAverages] = useState(false);
  const sleep = overviewComparison(minutes, day.baseline.minutes, "sleep");
  const variability = overviewComparison(
    partial ? null : hrv,
    day.baseline.hrv,
    "ms",
  );
  const heart = overviewComparison(resting, day.baseline.resting, "bpm");
  const averages = [
    sleep && "Sleep · " + sleep.average,
    variability && "HRV · " + variability.average,
    heart && "Resting HR · " + heart.average,
  ].filter(Boolean);
  return (
    <>
      <View style={s.line}>
        <View>
          <View style={s.dayHeading}>
            <Text
              accessibilityRole="header"
              style={[s.date, { flexShrink: 1 }]}
            >
              {formatDay.format(date)}
            </Text>
            {averages.length > 0 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Previous ${baselineDays}-day averages`}
                accessibilityState={{ expanded: showAverages }}
                onPress={() => setShowAverages(!showAverages)}
                hitSlop={8}
                style={({ pressed }) => [s.info, pressed && { opacity: 0.6 }]}
              >
                <Text style={{ fontSize: 18, color: colors.muted }}>ⓘ</Text>
              </Pressable>
            )}
          </View>
          {minutes !== null && (
            <Text style={s.note}>
              Sleeping HR ·{" "}
              {day.sleeping === null ? "—" : day.sleeping + " bpm"}
            </Text>
          )}
        </View>
        <View style={s.sleep}>
          <Text style={s.label}>
            {minutes === null
              ? "No sleep data"
              : "Sleep · " +
                Math.floor(minutes / 60) +
                " h " +
                (minutes % 60) +
                " min"}
          </Text>
          <Comparison comparison={sleep} />
        </View>
      </View>
      <View style={s.line}>
        <View style={s.metric}>
          <View style={s.metricHeading}>
            <Image
              accessible={false}
              style={s.metricIcon}
              source={require("../../assets/icons/variability.png")}
            />
            <Text style={s.tag}>HRV{partial ? " · PARTIAL" : ""}</Text>
          </View>
          <Text style={s.value}>{hrv === null ? "—" : hrv + " ms"}</Text>
          <Comparison comparison={variability} />
        </View>
        <View style={s.metric}>
          <View style={s.metricHeading}>
            <Image
              accessible={false}
              style={s.metricIcon}
              source={require("../../assets/icons/heart.png")}
            />
            <Text style={s.tag}>RESTING HR</Text>
          </View>
          <Text style={s.value}>
            {resting === null ? "—" : resting + " bpm"}
          </Text>
          <Comparison comparison={heart} />
        </View>
      </View>
      {showAverages && averages.length > 0 && (
        <View style={s.averages}>
          <Text style={s.label}>Your {baselineDays}-day averages</Text>
          <Text style={s.note}>{averages.join("\n")}</Text>
        </View>
      )}
    </>
  );
}

/** When Apple Health was last read, with a manual refresh. */
export function RefreshRow({
  label,
  loading,
  onRefresh,
}: {
  label: string;
  loading: boolean;
  onRefresh: () => void;
}) {
  return (
    <View style={s.refreshRow}>
      <Text style={s.note}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ busy: loading, disabled: loading }}
        disabled={loading}
        onPress={onRefresh}
        style={({ pressed }) => [s.refreshAction, pressed && { opacity: 0.65 }]}
      >
        <Text
          style={[
            s.label,
            { color: loading ? colors.muted : colors.accentText },
          ]}
        >
          {loading ? "Refreshing…" : "Refresh data"}
        </Text>
      </Pressable>
    </View>
  );
}

/** First read of Apple Health before any day is loaded. */
export function ReadHealthButton({
  loading,
  onPress,
}: {
  loading: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy: loading, disabled: loading }}
      disabled={loading}
      onPress={onPress}
      style={s.button}
    >
      <Text
        style={[
          s.tag,
          { color: colors.background, fontSize: 12, fontWeight: "800" },
        ]}
      >
        {loading ? "READING…" : "READ HEALTH DATA"}
      </Text>
    </Pressable>
  );
}

const DayRow = memo(function DayRow({
  active,
  day,
  load,
}: {
  active: boolean;
  day: Day;
  load: RecentLoad | null | undefined;
}) {
  return (
    <View style={s.row}>
      <DayMetrics day={day} />
      <RecentLoadRow load={load} />
      <MorningCheckIn date={day.date} />
      <SimilarMornings day={day} load={load} active={active} />
      <Workouts sessions={day.workouts} />
    </View>
  );
});
export function HealthPanel({ onTabChange }: { onTabChange: () => void }) {
  const [revision, setRevision] = useState(0);
  const [data, setData] =
    useState<Awaited<ReturnType<typeof readHealth>>>(null);
  const rows = data?.rows ?? [];
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [mode, setMode] = useState<"Daily" | "Trends">("Daily");
  const dailyRow = rows.find((row) => row.date === selected) ?? rows[0];
  const [starting, setStarting] = useState(supported);
  const started = useRef(false);
  const [loadedAt, setLoadedAt] = useState<Date>();
  const today = useToday();
  useEffect(() => {
    if (!supported) return;
    let cancelled = false;
    dailyEnabled()
      .then((enabled) => {
        if (enabled && !cancelled && !started.current)
          return load(undefined, undefined, true);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setStarting(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    if (!supported || loading || mode !== "Daily" || !data) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (
        state === "active" &&
        shouldAdvanceDaily(selected, loadedAt, new Date())
      )
        void load(undefined, undefined, true);
    });
    return () => sub.remove();
  }, [loading, mode, selected, data, loadedAt]);
  async function load(end?: number, target?: number, automatic = false) {
    if (loading) return;
    started.current = true;
    onTabChange();
    setLoading(true);
    setMessage("");

    try {
      const { readHealth } = await import("./readHealth");
      const result = await readHealth(end);
      if (!result) setMessage("Apple Health is unavailable on this device.");
      else {
        if (
          !automatic &&
          result.rows[0]?.date === new Date().setHours(0, 0, 0, 0) &&
          result.rows.some(
            (d) => d.minutes || d.hrv || d.resting || d.workouts?.length,
          )
        )
          void enableDaily().catch(() => {});
        // Historical HealthKit snapshots use the selected date as their cutoff.
        setLoadedAt(new Date());
        setRevision((v) => v + 1);
        setData(result);
        setSelected(target ?? result.rows[0].date);
        if (result.failed.length)
          setMessage(
            "Couldn’t load " +
              result.failed.join(", ") +
              ". Unlock your iPhone and retry.",
          );
        else if (
          result.rows.every(
            (d) =>
              d.minutes === null &&
              d.hrv === null &&
              d.resting === null &&
              !d.workouts?.length,
          )
        )
          setMessage(
            "No readings found. Check your data and access for Déjà Vu in Apple Health.",
          );
      }
    } catch {
      setMessage(
        "Couldn’t read Apple Health. Unlock your iPhone and try again.",
      );
    } finally {
      setLoading(false);
    }
  }
  return (
    <View style={s.panel}>
      <View style={s.line}>
        <Text style={s.title}>Overview</Text>
        {!!rows.length && selected !== new Date().setHours(0, 0, 0, 0) && (
          <Pressable
            disabled={loading}
            accessibilityRole="button"
            hitSlop={10}
            onPress={() => load()}
          >
            <Text style={[s.label, { color: colors.accentText }]}>Today</Text>
          </Pressable>
        )}
      </View>
      {data && rows.length ? (
        <Week
          mode={mode}
          setMode={setMode}
          history={data.history}
          revision={revision}
          busy={loading}
          onJump={(end, day) => load(end, day)}
          onTabChange={onTabChange}
          rows={rows}
          selected={selected}
          onSelect={setSelected}
        />
      ) : loading ? (
        <Skeleton loading variant="overview" label="Reading Apple Health">
          {null}
        </Skeleton>
      ) : (
        <Text style={s.note}>
          {supported
            ? "Sleep, heart metrics, workouts and cycling power stay on your iPhone."
            : "Open the iOS development build on your iPhone to read Apple Health."}
        </Text>
      )}
      {!rows.length && !starting && !loading && <MorningCheckIn />}
      {!!message && (
        <Text accessibilityLiveRegion="polite" style={s.note}>
          {message}
        </Text>
      )}
      {supported &&
        (rows.length && loadedAt ? (
          <RefreshRow
            label={refreshLabel(loadedAt, today, !!data?.failed.length)}
            loading={loading}
            onRefresh={() => load(rows[0].date, selected ?? undefined)}
          />
        ) : (
          <ReadHealthButton loading={loading} onPress={() => load()} />
        ))}
      {mode === "Daily" && dailyRow && (
        <DataSources key={dailyRow.date} day={dailyRow} />
      )}
    </View>
  );
}
const s = StyleSheet.create({
  tabs: {
    flexDirection: "row",
    backgroundColor: colors.background,
    padding: 3,
    borderRadius: 14,
  },
  tab: {
    flex: 1,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 11,
  },
  selectedTab: { backgroundColor: colors.secondaryAction },
  panel: {
    backgroundColor: colors.panel,
    padding: 18,
    gap: 12,
    borderRadius: 22,
  },
  title: { fontSize: 24, fontWeight: "700", color: colors.text },
  tag: {
    color: colors.muted,
    fontSize: 11,
    letterSpacing: 1.1,
    fontWeight: "700",
  },
  note: { color: colors.muted, lineHeight: 19, fontSize: 13 },
  row: {
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: 14,
  },
  line: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 12,
  },
  metricHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  metricIcon: { width: 18, height: 18, tintColor: colors.muted },
  dayHeading: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
  },
  info: {
    minWidth: 32,
    minHeight: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  sleep: { paddingTop: 5, gap: 6, alignItems: "flex-end", marginLeft: "auto" },
  averages: {
    backgroundColor: colors.background,
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  average: { fontSize: 12, color: colors.muted, lineHeight: 17 },
  change: {
    fontSize: 12,
    color: colors.text,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  metric: { flexGrow: 1, flexBasis: 110, gap: 4, paddingTop: 8 },
  value: {
    color: colors.text,
    fontSize: 21,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  label: {
    color: colors.text,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  training: { gap: 8, marginTop: 10 },
  session: {
    backgroundColor: colors.background,
    borderLeftColor: colors.accent,
    borderLeftWidth: 2,
    borderRadius: 12,
    padding: 12,
    gap: 5,
  },
  workoutDots: {
    position: "absolute",
    bottom: 4,
    flexDirection: "row",
    gap: 3,
  },
  workoutDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  week: {
    flexDirection: "row",
    gap: 3,
    marginHorizontal: -6,
    paddingVertical: 4,
  },
  dayButton: {
    flex: 1,
    minHeight: 58,
    paddingVertical: 10,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  active: {
    backgroundColor: colors.accent,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  weekday: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.5,
    color: colors.muted,
  },
  number: {
    fontSize: 16,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    color: colors.text,
  },
  selectedText: { color: colors.background },
  date: { fontSize: 18, fontWeight: "700", color: colors.text },
  refreshRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    columnGap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.tileEdge,
  },
  refreshAction: { minHeight: 44, justifyContent: "center" },
  button: {
    alignItems: "center",
    padding: 15,
    borderRadius: 15,
    backgroundColor: colors.accent,
  },
});
