import { dayAfterSwipe, isHorizontalSwipe } from "./dayNavigation";
import { colors } from "../colors";
import Constants from "expo-constants";
import { useMemo, useRef, useState } from "react";
import {
  Animated,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { readHealth } from "./readHealth";

type Day = NonNullable<Awaited<ReturnType<typeof readHealth>>>["rows"][number];
const supported =
  Platform.OS === "ios" && Constants.executionEnvironment !== "storeClient";
const formatDay = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
});

const clock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
function workoutDuration(seconds: number) {
  const h = Math.floor(seconds / 3600),
    m = Math.floor((seconds % 3600) / 60);
  return [
    h && h + " h",
    m && m + " min",
    ((!h && !m) || seconds % 60 > 0) && (seconds % 60) + " s",
  ]
    .filter(Boolean)
    .join(" ");
}

function Workouts({ sessions }: { sessions: Day["workouts"] }) {
  if (!sessions) return <Text style={s.note}>Workouts unavailable</Text>;
  if (!sessions.length) return <Text style={s.note}>No workouts found</Text>;
  return (
    <View style={s.training}>
      <Text style={s.tag}>
        {sessions.length} {sessions.length === 1 ? "WORKOUT" : "WORKOUTS"}
      </Text>
      {sessions.map((item) => (
        <View key={item.id} style={s.session}>
          <View style={s.line}>
            <Text style={s.label}>
              {clock.format(item.start)} · {item.activity}
            </Text>
            <Text style={s.label}>{workoutDuration(item.seconds)}</Text>
          </View>
          <Text style={s.note}>
            {[
              item.meters != null &&
                (item.meters < 1000
                  ? Math.round(item.meters) + " m"
                  : (item.meters / 1000).toFixed(2) + " km"),
              item.cycling &&
                (item.watts === null
                  ? "Avg power unavailable"
                  : item.watts + " W avg"),
              item.source,
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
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

function Week({
  rows,
  selected,
  onSelect,
}: {
  rows: Day[];
  selected: number | null;
  onSelect: (date: number) => void;
}) {
  const days = useMemo(() => [...rows].reverse(), [rows]);
  const index = days.findIndex((day) => day.date === selected);
  const current = index < 0 ? days.length - 1 : index;
  const offset = useRef(new Animated.Value(0)).current;
  const responder = useMemo(() => {
    function reset() {
      Animated.spring(offset, {
        toValue: 0,
        useNativeDriver: true,
        overshootClamping: true,
        speed: 30,
      }).start();
    }
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => isHorizontalSwipe(g.dx, g.dy),
      onPanResponderGrant: () => offset.stopAnimation(),
      onPanResponderMove: (_, g) => {
        const edge =
          (current === 0 && g.dx > 0) ||
          (current === days.length - 1 && g.dx < 0);
        offset.setValue(
          Math.sign(g.dx) * Math.min(32, Math.abs(g.dx) * (edge ? 0.08 : 0.35)),
        );
      },
      onPanResponderRelease: (_, g) => {
        const next = dayAfterSwipe(current, days.length, g.dx, g.dy, g.vx);
        if (next !== current) {
          offset.setValue(-Math.sign(g.dx) * 24);
          onSelect(days[next].date);
        }
        reset();
      },
      onPanResponderTerminate: reset,
    });
  }, [current, days, offset, onSelect]);
  return (
    <>
      <View style={s.week}>
        {days.map((day, i) => {
          const active = i === current;
          return (
            <Pressable
              key={day.date}
              accessibilityRole="button"
              accessibilityLabel={fullDate.format(day.date)}
              accessibilityState={{ selected: active }}
              onPress={() => onSelect(day.date)}
              style={({ pressed }) => [
                s.dayButton,
                active && s.active,
                pressed && { opacity: 0.75 },
              ]}
            >
              <Text
                maxFontSizeMultiplier={1.2}
                style={[s.weekday, active && s.selectedText]}
              >
                {weekday.format(day.date).slice(0, 2).toUpperCase()}
              </Text>
              <Text
                maxFontSizeMultiplier={1.3}
                style={[s.number, active && s.selectedText]}
              >
                {new Date(day.date).getDate()}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={{ overflow: "hidden" }} {...responder.panHandlers}>
        <Animated.View style={{ transform: [{ translateX: offset }] }}>
          <DayRow day={days[current]} />
        </Animated.View>
      </View>
    </>
  );
}

function DayRow({ day }: { day: Day }) {
  const {
    date,
    minutes,
    source,
    hrv,
    resting,
    count,
    hrvSource,
    restingSource,
    partial,
  } = day;
  return (
    <View style={s.row}>
      <View style={s.line}>
        <Text accessibilityRole="header" style={s.date}>
          {formatDay.format(date)}
        </Text>
        <Text style={s.label}>
          {minutes === null
            ? "No sleep data"
            : Math.floor(minutes / 60) + " h " + (minutes % 60) + " min"}
        </Text>
      </View>
      {source && <Text style={s.note}>Sleep · {source}</Text>}
      <View style={s.line}>
        <View style={s.metric}>
          <Text style={s.tag}>HRV{partial ? " · SO FAR" : ""}</Text>
          <Text style={s.value}>{hrv === null ? "—" : hrv + " ms"}</Text>
          {hrvSource && (
            <Text style={s.note}>
              {count} {count === 1 ? "sample" : "samples"} · {hrvSource}
            </Text>
          )}
        </View>
        <View style={s.metric}>
          <Text style={s.tag}>RESTING HR</Text>
          <Text style={s.value}>
            {resting === null ? "—" : resting + " bpm"}
          </Text>
          {restingSource && <Text style={s.note}>{restingSource}</Text>}
        </View>
      </View>
      <Workouts sessions={day.workouts} />
    </View>
  );
}
export function HealthPanel() {
  const [rows, setRows] = useState<Day[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  async function load() {
    setLoading(true);
    setMessage("");
    setRows([]);
    try {
      const { readHealth } = await import("./readHealth");
      const result = await readHealth();
      if (!result) setMessage("Apple Health is unavailable on this device.");
      else {
        setRows(result.rows);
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
      <Text style={[s.tag, { color: colors.accentText }]}>
        APPLE HEALTH / ON DEVICE
      </Text>
      <Text style={s.title}>Last seven days</Text>
      {rows.length ? (
        <>
          <Week rows={rows} selected={selected} onSelect={setSelected} />
          <Text style={s.note}>
            HRV · Mean SDNN from midnight to 6 am. Resting HR · Latest daily
            reading. A dash means no reading is available.
          </Text>
        </>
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
      {supported && (
        <Pressable
          accessibilityRole="button"
          disabled={loading}
          onPress={load}
          style={s.button}
        >
          <Text
            style={[
              s.tag,
              { color: colors.background, fontSize: 12, fontWeight: "800" },
            ]}
          >
            {loading
              ? "READING…"
              : rows.length
                ? "REFRESH DATA"
                : "READ HEALTH DATA"}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
const s = StyleSheet.create({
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
  week: {
    flexDirection: "row",
    gap: 3,
    marginHorizontal: -6,
    paddingVertical: 4,
  },
  dayButton: {
    flex: 1,
    minHeight: 58,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  active: { backgroundColor: colors.accent },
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
  button: {
    alignItems: "center",
    padding: 15,
    borderRadius: 15,
    backgroundColor: colors.accent,
  },
});
