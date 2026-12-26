import Constants from "expo-constants";
import { watchNotes } from "./src/sync/device";
import { Settings } from "./src/settings/Settings";
import { Skeleton } from "./src/Skeleton";
import { colors } from "./src/colors";
import {
  HealthPanel,
  type HealthLayout,
  type HealthMode,
} from "./src/health/HealthPanel";
import { visibleBottom } from "./src/health/dayNavigation";
import {
  FloatingHeader,
  headerSpace,
  settledOffset,
  tabOrder,
} from "./src/navigation/FloatingHeader";
import { pinnedOffset } from "./src/navigation/motion";
import { PageSwap } from "./src/navigation/PageSwap";
import { Stack } from "./src/navigation/Stack";
import {
  type ComponentRef,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Animated,
  Platform,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  type ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import type { demo } from "../deja-vu-bff/src/mornings";
import { privateAddress } from "./src/pairing/origin";

const showDemo = process.env.EXPO_PUBLIC_SHOW_DEMO === "true";
// The header floats over the page, so the page clears the status bar itself.
const inset = Platform.OS === "ios" ? Constants.statusBarHeight : 0;
const pagePadding = 24;
const url = process.env.EXPO_PUBLIC_BFF_BASE_URL ?? "http://127.0.0.1:3017";
const duration = (m: number) => Math.floor(m / 60) + " h " + (m % 60) + " min";
const labels = {
  target: "Target met",
  below: "Below target",
  rest: "Rest day",
};

export default function App() {
  useEffect(() => watchNotes(privateAddress), []);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollY = useRef(new Animated.Value(0)).current;
  const offset = useRef(0);
  const bottom = useRef(0);
  const [minHeight, setMinHeight] = useState(0);
  const [viewport, setViewport] = useState(0);
  // A new object per switch, so the scroll below runs after every switch.
  const [swap, setSwap] = useState({ shift: 0 });
  const pendingScroll = useRef<number>(null);
  // Scroll once the leaving page holds its place, so it never jumps first.
  useLayoutEffect(() => {
    if (pendingScroll.current === null) return;
    scroller.current?.scrollTo({ y: pendingScroll.current, animated: false });
    pendingScroll.current = null;
  }, [swap]);
  const [settings, setSettings] = useState(false);
  const closeSettings = () => setSettings(false);
  function trackPosition({
    nativeEvent: e,
  }: NativeSyntheticEvent<NativeScrollEvent>) {
    offset.current = e.contentOffset.y;
    bottom.current = visibleBottom(
      e.contentOffset.y,
      e.layoutMeasurement.height,
      e.contentSize.height,
    );
  }
  function releaseSpace(event: NativeSyntheticEvent<NativeScrollEvent>) {
    trackPosition(event);
    const limit = bottom.current;
    setMinHeight((previous) => Math.min(previous, limit));
  }
  // The header reads the offset on the UI thread. The listener only updates refs.
  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
        useNativeDriver: true,
        listener: trackPosition,
      }),
    [scrollY],
  );

  function screens({ day, ready, mode, switchMode, panel }: HealthLayout) {
    // The header stays settled: a scrolled page moves up to just below it,
    // and the leaving tab keeps its place while it slides away.
    function choose(tab: HealthMode) {
      if (tab === mode) return;
      const from = offset.current;
      const to = pinnedOffset(from, settledOffset);
      if (to !== from) {
        pendingScroll.current = to;
        bottom.current = Math.ceil(to + viewport);
      }
      setSwap({ shift: to - from });
      switchMode(tab);
    }
    return (
      <Stack
        onBack={closeSettings}
        base={
          <View style={s.app}>
            <FloatingHeader
              scrollY={scrollY}
              inset={inset}
              tabs={ready ? { mode, choose } : null}
              onSettings={() => setSettings(true)}
            />
            <Animated.ScrollView
              ref={scroller}
              contentInsetAdjustmentBehavior="never"
              scrollsToTop={!settings}
              contentContainerStyle={[
                s.content,
                {
                  paddingTop: inset + headerSpace,
                  // Room to settle the header even above a short page.
                  minHeight: Math.max(minHeight, viewport + settledOffset),
                },
              ]}
              scrollEventThrottle={16}
              onLayout={({ nativeEvent }) =>
                setViewport(nativeEvent.layout.height)
              }
              onScroll={onScroll}
              onScrollEndDrag={releaseSpace}
              onMomentumScrollEnd={releaseSpace}
              onScrollToTop={() => setMinHeight(0)}
            >
              <PageSwap
                page={mode}
                order={tabOrder}
                gap={pagePadding}
                shift={swap.shift}
              >
                {panel}
              </PageSwap>
              {showDemo && <MorningDemo />}
            </Animated.ScrollView>
          </View>
        }
        top={
          settings && (
            <View style={[s.app, { paddingTop: inset }]}>
              <Settings
                day={day}
                address={Platform.OS === "ios" ? privateAddress : undefined}
                back={mode}
                close={closeSettings}
              />
            </View>
          )
        }
      />
    );
  }

  return (
    <View style={s.app}>
      <StatusBar style="light" />
      <HealthPanel onTabChange={() => setMinHeight(bottom.current)}>
        {screens}
      </HealthPanel>
    </View>
  );
}

/** The legacy morning report from the BFF demo endpoint. */
function MorningDemo() {
  const [data, setData] = useState<typeof demo>();
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    fetch(url + "/v1/demo/mornings", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw Error();
        return response.json();
      })
      .then(setData)
      .catch(() => setFailed(true))
      .finally(() => clearTimeout(timer));
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [attempt]);

  return (
    <>
      <Text style={s.tag}>DEMO / MORNING REPORT</Text>
      {!data ? (
        failed ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setFailed(false);
              retry(attempt + 1);
            }}
          >
            <Text style={s.body}>
              Couldn’t load your report. Tap to retry ↻
            </Text>
          </Pressable>
        ) : (
          <Skeleton loading variant="report" label="Comparing mornings">
            {null}
          </Skeleton>
        )
      ) : (
        <>
          <Text style={s.title}>
            Similar mornings{" "}
            <Text style={{ color: colors.accentText }}>
              {data.matches.length}
            </Text>
          </Text>
          <View style={s.row}>
            <Text style={s.metric}>HRV {data.today.hrv} ms</Text>
            <Text style={s.metric}>Sleep {duration(data.today.sleep)}</Text>
          </View>
          <Text style={s.body}>
            {data.trained
              ? `You hit your power target in ${data.reached} of ${data.trained} ${data.trained === 1 ? "workout" : "workouts"}.`
              : "No workouts to compare."}
          </Text>
          <View style={[s.row, { gap: 5 }]}>
            {data.matches.map((day) => (
              <View
                key={day.date}
                style={{
                  flex: 1,
                  height: 5,
                  borderRadius: 3,
                  backgroundColor:
                    day.outcome === "target"
                      ? colors.accent
                      : day.outcome === "rest"
                        ? colors.divider
                        : colors.steel,
                }}
              />
            ))}
          </View>
          <Text style={s.note}>Match criteria · HRV ±5 ms / Sleep ±30 min</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            style={s.button}
            onPress={() => setExpanded(!expanded)}
          >
            <Text
              style={{ color: colors.text, fontWeight: "700", fontSize: 16 }}
            >
              {expanded ? "Hide details   ↑" : "Compare mornings   ↓"}
            </Text>
          </Pressable>
          {expanded &&
            data.matches.map((day) => (
              <View key={day.date} style={s.entry}>
                <View style={s.row}>
                  <Text style={s.metric}>{day.date}</Text>
                  <Text style={s.metric}>{labels[day.outcome]}</Text>
                </View>
                <Text style={s.note}>
                  HRV {day.hrv} ms / Sleep {duration(day.sleep)}
                </Text>
              </View>
            ))}
        </>
      )}
    </>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
  },
  app: { flex: 1, backgroundColor: colors.background },
  tag: {
    color: colors.accentText,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.6,
  },
  content: {
    paddingHorizontal: pagePadding,
    paddingBottom: 48,
    gap: 17,
  },
  title: {
    fontSize: 32,
    fontWeight: "800",
    letterSpacing: -1.2,
    color: colors.text,
  },
  metric: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  body: { fontSize: 19, lineHeight: 27, color: colors.text },
  note: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  button: {
    backgroundColor: colors.secondaryAction,
    borderRadius: 18,
    padding: 18,
    alignItems: "center",
  },
  entry: {
    borderTopColor: colors.divider,
    borderTopWidth: 1,
    paddingTop: 16,
    gap: 6,
  },
});
