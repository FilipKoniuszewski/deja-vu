import { OpenReportDay } from "../recall/ReportSourceLink";
import { Skeleton } from "../Skeleton";
import {
  dailyEnabled,
  enableDaily,
  shouldAdvanceDaily,
  refreshLabel,
} from "./dailyStartup";
import { useReducedMotion } from "../useReducedMotion";
import { useToday } from "../useToday";
import { WeekEntry } from "../training/SimilarWeeks";
import { SimilarWorkouts } from "../training/SimilarWorkouts";
import { useTrainingIndex } from "../training/shared";
import type { Index } from "../training/readTraining";
import { useRecentLoad } from "./RecentLoadRow";
import type { DailyLoad } from "./recentLoad";
import { baselineDays } from "./baseline";
import { overviewComparison } from "./overview";
import type { TrendDay } from "./trends";
import { WorkoutHeart } from "../health/WorkoutHeart";
import { ZoneBar } from "./ZoneDistribution";
import { subscribeZones, zoneRevision } from "./zoneStore";
import { DayCalendar, WeekArrow } from "./DateNavigator";
import { DayStory } from "./DayStory";
import { Chevron } from "../Chevron";

import { WeeklyTrends } from "./WeeklyTrends";
import { clock, workoutDuration, workoutDetails } from "./formatWorkout";
import { SimilarMornings } from "../recall/SimilarMornings";
import { WorkoutCheckIn } from "../checkin/WorkoutCheckIn";
import { MorningCheckIn, useMorningCheckIn } from "../checkin/MorningCheckIn";
import {
  monthStart,
  pageAtOffset,
  shiftDay,
  workoutIndicator,
} from "./dayNavigation";
import { colors } from "../colors";
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Animated,
  AppState,
  Platform,
  type ScrollView,
  useWindowDimensions,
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
// Short weekday, so an earlier day's title shares one line with its link.
const earlierDay = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "long",
});
const longDay = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
});

// Zone totals come from the cached load records. Today's workouts are read on
// demand; earlier ones were already scored for the seven-day load.
function useDayZones(date: number, active: boolean, sessions: Day["workouts"]) {
  const revision = useSyncExternalStore(subscribeZones, zoneRevision);
  const [zones, setZones] = useState<Map<string, number[]>>();
  const wanted = active && !!sessions?.length;
  useEffect(() => {
    if (!wanted) return;
    const controller = new AbortController();
    import("./workouts")
      .then(({ readLoadRecords }) =>
        readLoadRecords(date, shiftDay(date, 1), controller.signal),
      )
      .then((records) => {
        if (controller.signal.aborted) return;
        setZones(
          new Map(
            records.flatMap((record) =>
              record.zones ? [[record.id, record.zones] as const] : [],
            ),
          ),
        );
      })
      .catch(() => {});
    return () => controller.abort();
  }, [wanted, date, sessions, revision]);
  return zones;
}

function Workouts({
  index,
  sessions,
  heading,
  zones,
}: {
  index: Index | null | undefined;
  sessions: Day["workouts"];
  heading?: string | null;
  zones?: Map<string, number[]>;
}) {
  return (
    <DayWorkouts sessions={sessions} heading={heading}>
      {(item) => (
        <>
          <ZoneBar totals={zones?.get(item.id)} />
          <WorkoutHeart session={item} />
          <SimilarWorkouts item={item} today={sessions!} index={index} />
          <WorkoutCheckIn session={item} />
        </>
      )}
    </DayWorkouts>
  );
}

/** Workouts recorded on the selected day. Each session renders its heart rate and check-in below. */
export function DayWorkouts({
  sessions,
  heading,
  children,
}: {
  /** `null` when workouts could not be read. */
  sessions: Session[] | null;
  /** Shown above the list. `null` hides it inside a day story. */
  heading?: string | null;
  children: (session: Session) => React.ReactNode;
}) {
  const count = sessions?.length
    ? sessions.length + (sessions.length === 1 ? " WORKOUT" : " WORKOUTS")
    : "WORKOUTS";
  return (
    <View style={heading === null ? s.storyTraining : s.training}>
      {heading !== null && (
        <Text accessibilityRole="header" style={s.tag}>
          {heading ?? count}
        </Text>
      )}
      {!sessions?.length && (
        <Text style={s.note}>{workoutIndicator(sessions?.length).label}</Text>
      )}
      {sessions?.map((item) => (
        <View key={item.id} style={[s.session, heading === null && s.inset]}>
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
  onToday,
  mode,
  busy,
  rows,
  selected,
  onSelect,
}: {
  revision: number;
  rows: Day[];
  history: TrendDay[];
  mode: "Daily" | "Trends";
  busy: boolean;
  onJump: (end: number, day: number) => void;
  onToday: () => void;
  selected: number | null;
  onSelect: (date: number) => void;
}) {
  const days = useMemo(() => [...rows].reverse(), [rows]);
  const loads = useRecentLoad(days);
  const index = days.findIndex((day) => day.date === selected);
  const current = index < 0 ? days.length - 1 : index;
  const [calendar, setCalendar] = useState<number | null>(null);
  const onCalendar = useCallback(
    (date: number) => setCalendar(monthStart(date)),
    [],
  );
  const nights = useMemo(
    () => new Map(history.map((night) => [night.date, night])),
    [history],
  );

  const end = days[days.length - 1].date;
  const [width, setWidth] = useState(0);
  return (
    <View
      style={{ gap: 12 }}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
    >
      {width > 0 &&
        (mode === "Trends" ? (
          <WeeklyTrends
            days={history}
            initial={days[current].date}
            width={width}
          />
        ) : (
          <OpenReportDay.Provider
            value={busy ? undefined : (date) => onJump(date, date)}
          >
            <DayPager
              loads={loads}
              key={String(width) + "-" + revision}
              width={width}
              days={days}
              current={current}
              onSelect={onSelect}
              busy={busy}
              nights={nights}
              loadedUntil={end}
              onToday={onToday}
              onCalendar={onCalendar}
              leading={
                <WeekArrow
                  back
                  end={end}
                  current={days[current].date}
                  busy={busy}
                  onJump={onJump}
                />
              }
              trailing={
                <WeekArrow
                  end={end}
                  current={days[current].date}
                  busy={busy}
                  onJump={onJump}
                />
              }
            />
          </OpenReportDay.Provider>
        ))}
      <DayCalendar
        month={calendar}
        current={days[current].date}
        onMonth={setCalendar}
        onJump={onJump}
      />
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
  busy,
  nights,
  loadedUntil,
  onToday,
  onCalendar,
  leading,
  trailing,
}: {
  loads: ReturnType<typeof useRecentLoad>;
  days: Day[];
  width: number;
  current: number;
  onSelect: (date: number) => void;
  busy: boolean;
  nights: Map<number, TrendDay>;
  /** Last night in the loaded history. Later nights are read on demand. */
  loadedUntil: number;
  onToday: () => void;
  onCalendar: (date: number) => void;
  leading: React.ReactNode;
  trailing: React.ReactNode;
}) {
  const training = useTrainingIndex(days);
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
    // Storybook freezes the clock, so a timed animation would never finish there.
    if (!measured || !switched || reduced || Platform.OS === "web") {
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
        {leading}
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
        {trailing}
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
              index={current === i ? training : undefined}
              active={current === i}
              day={day}
              daily={loads === null ? null : loads?.get(day.date)}
              busy={busy}
              next={
                shiftDay(day.date, 1) > loadedUntil
                  ? undefined
                  : (nights.get(shiftDay(day.date, 1)) ?? null)
              }
              onToday={onToday}
              onCalendar={onCalendar}
            />
          </View>
        ))}
      </Animated.ScrollView>
    </>
  );
}

function Vital({
  label,
  value,
  unit,
  change,
  first,
  stacked,
}: {
  stacked: boolean;
  label: string;
  value: React.ReactNode | null;
  unit: string;
  change: string | null;
  first?: boolean;
}) {
  return (
    <View style={stacked ? s.vitalRow : [s.vital, !first && s.vitalDivider]}>
      <Text style={[s.vitalLabel, stacked && { marginRight: "auto" }]}>
        {label}
      </Text>
      <Text style={s.vitalValue}>
        {value ?? "—"}
        {value !== null && <Text style={s.unit}> {unit}</Text>}
      </Text>
      {!!change && <Text style={s.vitalChange}>{change}</Text>}
    </View>
  );
}

/** Sleep, HRV and resting HR for one day. Tap for averages and sleeping HR. */
export function DayMetrics({
  day,
}: {
  day: Pick<
    Day,
    "date" | "minutes" | "hrv" | "resting" | "partial" | "sleeping" | "baseline"
  >;
}) {
  const { minutes, hrv, resting, partial } = day;
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState<number>();
  const stacked = width !== undefined && width < 285 * fontScale;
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
  const sleepValue =
    minutes === null ? null : Math.floor(minutes / 60) + " h " + (minutes % 60);
  const spoken = [
    "Sleep " +
      (minutes === null
        ? "not recorded"
        : sleepValue +
          " min" +
          (sleep ? ", " + sleep.difference + " vs usual" : "")),
    "HRV " +
      (hrv === null
        ? "not recorded"
        : hrv +
          " ms" +
          (partial
            ? ", partial night"
            : variability
              ? ", " + variability.difference + " vs usual"
              : "")),
    "Resting heart rate " +
      (resting === null
        ? "not recorded"
        : resting +
          " bpm" +
          (heart ? ", " + heart.difference + " vs usual" : "")),
  ].join(". ");
  const expandable = averages.length > 0 || minutes !== null;
  return (
    <>
      <Pressable
        accessibilityRole={expandable ? "button" : "summary"}
        accessibilityLabel={spoken}
        accessibilityHint={
          expandable
            ? "Shows your previous " +
              baselineDays +
              "-day averages and sleeping heart rate"
            : undefined
        }
        accessibilityState={expandable ? { expanded: showAverages } : undefined}
        disabled={!expandable}
        onPress={() => setShowAverages(!showAverages)}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        style={({ pressed }) => [
          s.vitals,
          stacked && { flexDirection: "column", gap: 6 },
          pressed && { opacity: 0.8 },
        ]}
      >
        <Vital
          stacked={stacked}
          first
          label="Sleep"
          // Small units keep long nights on one line in a third of the width.
          value={
            minutes === null ? null : (
              <>
                {Math.floor(minutes / 60)}
                <Text style={s.unit}>{"\u2009h\u2009"}</Text>
                {minutes % 60}
              </>
            )
          }
          unit="m"
          change={sleep?.difference ?? null}
        />
        <Vital
          stacked={stacked}
          label="HRV"
          value={hrv === null ? null : String(hrv)}
          unit="ms"
          change={partial ? "Partial" : (variability?.difference ?? null)}
        />
        <Vital
          stacked={stacked}
          label="Resting HR"
          value={resting === null ? null : String(resting)}
          unit="bpm"
          change={heart?.difference ?? null}
        />
      </Pressable>
      {showAverages && expandable && (
        <View style={s.averages}>
          {averages.length > 0 && (
            <>
              <Text style={s.label}>
                Your previous {baselineDays}-day averages
              </Text>
              <Text style={s.note}>{averages.join("\n")}</Text>
            </>
          )}
          {minutes !== null && (
            <Text style={s.note}>
              Sleeping HR ·{" "}
              {day.sleeping === null ? "—" : day.sleeping + " bpm"}
            </Text>
          )}
        </View>
      )}
    </>
  );
}

/** The selected day's title. It opens the calendar; past days link back to today. */
function DayHeader({
  date,
  today,
  busy,
  onCalendar,
  onToday,
}: {
  date: number;
  today: boolean;
  busy: boolean;
  onCalendar: (date: number) => void;
  onToday: () => void;
}) {
  return (
    <View style={s.dayHead}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={"Choose a day, " + fullDate.format(date)}
        disabled={busy}
        hitSlop={8}
        onPress={() => onCalendar(date)}
        style={({ pressed }) => [s.dayTitle, pressed && { opacity: 0.65 }]}
      >
        <Text
          accessibilityRole="header"
          adjustsFontSizeToFit
          numberOfLines={1}
          style={s.dayTitleText}
        >
          {today ? "Today" : earlierDay.format(date)}
        </Text>
        <Chevron expanded={false} />
      </Pressable>
      {today ? (
        <Text style={s.note}>{longDay.format(date)}</Text>
      ) : (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          hitSlop={10}
          onPress={onToday}
        >
          <Text style={[s.label, { color: colors.accentText }]}>
            Back to today
          </Text>
        </Pressable>
      )}
    </View>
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
      <Text style={s.buttonText}>
        {loading ? "Reading…" : "Read health data"}
      </Text>
    </Pressable>
  );
}

const DayRow = memo(function DayRow({
  index,
  active,
  day,
  daily,
  busy,
  next,
  onToday,
  onCalendar,
}: {
  index: Index | null | undefined;
  active: boolean;
  day: Day;
  daily: DailyLoad | null | undefined;
  busy: boolean;
  next: TrendDay | null | undefined;
  onToday: () => void;
  onCalendar: (date: number) => void;
}) {
  const load = daily === null ? null : daily?.load;
  const checkIn = useMorningCheckIn(day.date);
  const zones = useDayZones(day.date, active, day.workouts);
  const today = !checkIn.history;
  const count = day.workouts?.length;
  return (
    <View style={s.row}>
      <DayHeader
        date={day.date}
        today={today}
        busy={busy}
        onCalendar={onCalendar}
        onToday={onToday}
      />
      <DayMetrics day={day} />
      <WeekEntry daily={daily} day={day.date} index={index} />
      {today ? (
        <>
          <SimilarMornings
            day={day}
            load={load}
            active={active}
            checkIn={checkIn}
          />
          <Workouts
            index={index}
            sessions={day.workouts}
            zones={zones}
            heading={
              count
                ? "TODAY · " + count + (count === 1 ? " WORKOUT" : " WORKOUTS")
                : "TODAY’S WORKOUTS"
            }
          />
        </>
      ) : (
        <>
          <DayStory
            day={day}
            checkIn={checkIn}
            next={next}
            action={<SimilarMornings day={day} load={load} active={active} />}
            details={
              <Workouts
                index={index}
                sessions={day.workouts}
                heading={null}
                zones={zones}
              />
            }
          />
        </>
      )}
      {checkIn.sheet}
    </View>
  );
});
export function HealthPanel({
  onTabChange,
  header,
}: {
  onTabChange: () => void;
  header: (day: Day | undefined) => React.ReactNode;
}) {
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
  const latestLoad = useRef<typeof load>(null!);
  const goToday = useCallback(() => void latestLoad.current(), []);
  function switchMode(tab: "Daily" | "Trends") {
    if (tab === mode) return;
    onTabChange();
    setMode(tab);
  }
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
  latestLoad.current = load;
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
    <>
      {header(dailyRow)}
      <View style={s.panel}>
        <View style={[s.line, { alignItems: "center" }]}>
          <Text accessibilityRole="header" style={s.title}>
            Overview
          </Text>
          {!!data && !!rows.length && (
            <View accessibilityRole="tablist" style={s.segment}>
              {(["Daily", "Trends"] as const).map((tab) => (
                <Pressable
                  key={tab}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: mode === tab }}
                  hitSlop={{ top: 6, bottom: 6 }}
                  onPress={() => switchMode(tab)}
                  style={[s.segmentItem, mode === tab && s.selectedTab]}
                >
                  <Text
                    style={[
                      s.segmentText,
                      mode !== tab && { color: colors.muted },
                    ]}
                  >
                    {tab}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
        {data && rows.length ? (
          <Week
            mode={mode}
            history={data.history}
            revision={revision}
            busy={loading}
            onJump={(end, day) => load(end, day)}
            onToday={goToday}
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
        {!rows.length && !starting && !loading && <MorningCheckIn />}
      </View>
    </>
  );
}
const s = StyleSheet.create({
  segment: {
    flexDirection: "row",
    backgroundColor: colors.background,
    borderRadius: 10,
    padding: 2,
  },
  segmentItem: {
    minHeight: 34,
    paddingHorizontal: 14,
    borderRadius: 8,
    justifyContent: "center",
  },
  segmentText: { color: colors.text, fontWeight: "600", fontSize: 14 },
  dayHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    columnGap: 12,
  },
  dayTitle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    minHeight: 44,
    flexShrink: 1,
  },
  dayTitleText: { fontSize: 22, fontWeight: "700", color: colors.text },
  vitals: {
    flexDirection: "row",
    backgroundColor: colors.background,
    borderRadius: 16,
    paddingVertical: 12,
  },
  vital: { flex: 1, paddingHorizontal: 12, gap: 2 },
  vitalRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    gap: 8,
    paddingHorizontal: 12,
  },
  vitalDivider: { borderLeftWidth: 1, borderLeftColor: colors.tileEdge },
  vitalLabel: { color: colors.muted, fontSize: 12, fontWeight: "600" },
  vitalValue: {
    color: colors.text,
    fontSize: 20,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  unit: { fontSize: 12, color: colors.muted, fontWeight: "600" },
  vitalChange: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  storyTraining: { gap: 8 },
  // Inside the earlier-day card, workouts step up to the panel color.
  inset: { backgroundColor: colors.panel },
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
  row: { gap: 14, paddingTop: 4 },
  line: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 12,
  },
  averages: {
    backgroundColor: colors.background,
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  label: {
    color: colors.text,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  training: { gap: 10, marginTop: 4 },
  session: {
    backgroundColor: colors.background,
    borderRadius: 14,
    padding: 14,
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
    justifyContent: "center",
    minHeight: 50,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: colors.accent,
  },
  buttonText: { color: colors.background, fontSize: 16, fontWeight: "700" },
});
