import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { colors as c } from "../colors";
import type { HealthMode } from "../health/HealthPanel";
import { useReducedMotion } from "../useReducedMotion";

export const tabOrder = ["Daily", "Trends"] as const;
const pad = 24;
const top = 16;
const row = 44;
/** Space above the page content, below the status bar. */
export const headerSpace = top + row + 17;
/**
 * Scroll distance after which the logo is gone and the controls float. Tab
 * switches keep the page at least this far down, so the header stays settled.
 */
export const settledOffset = 16;
const clamp = "clamp" as const;

type Tabs = { mode: HealthMode; choose: (tab: HealthMode) => void };

/**
 * The app header over the scrolling page. The logo scrolls away with the
 * page while Daily, Trends and the gear stay in place. Once content passes
 * underneath they float on their own surfaces above a fading scrim.
 */
export function FloatingHeader({
  scrollY,
  inset,
  tabs,
  onSettings,
}: {
  scrollY: Animated.Value;
  /** Status bar height, so the scrim also covers the clock. */
  inset: number;
  /** Null until Apple Health has loaded. */
  tabs: Tabs | null;
  onSettings: () => void;
}) {
  const under = scrollY.interpolate({
    inputRange: [9, 24],
    outputRange: [0, 1],
    extrapolate: clamp,
  });
  return (
    <View
      pointerEvents="box-none"
      style={[s.bar, { height: inset + top + row + 8 }]}
    >
      <Scrim solid={inset + top + row} opacity={under} />
      {/* Equal side columns keep the tabs on the screen's center line,
          although the logo is wider than the gear. */}
      <View pointerEvents="box-none" style={[s.row, { top: inset + top }]}>
        {/* The faded logo must not catch touches meant for the page. */}
        <View pointerEvents="none" style={s.side}>
          <Animated.Image
            source={require("../../assets/brand/reflection-mark.png")}
            resizeMode="contain"
            accessible
            accessibilityRole="header"
            accessibilityLabel="Deja Vu"
            style={[
              s.logo,
              {
                opacity: scrollY.interpolate({
                  inputRange: [0, settledOffset],
                  outputRange: [1, 0],
                  extrapolate: clamp,
                }),
                transform: [
                  {
                    translateY: scrollY.interpolate({
                      inputRange: [0, settledOffset],
                      outputRange: [0, -settledOffset],
                      extrapolate: clamp,
                    }),
                  },
                ],
              },
            ]}
          />
        </View>
        {tabs && (
          <View>
            <Animated.View
              pointerEvents="none"
              style={[s.surface, s.capsule, { opacity: under }]}
            />
            <SegmentTabs {...tabs} />
          </View>
        )}
        <View pointerEvents="box-none" style={[s.side, s.end]}>
          <View>
            <Animated.View
              pointerEvents="none"
              style={[s.surface, s.circle, { opacity: under }]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Settings"
              style={({ pressed }) => [s.gear, pressed && s.pressed]}
              onPress={onSettings}
            >
              <Image
                accessible={false}
                style={s.icon}
                source={require("../../assets/icons/settings.png")}
              />
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

/** Solid behind the status bar and controls, then a short fade into the page. */
function Scrim({
  solid,
  opacity,
}: {
  solid: number;
  opacity: Animated.AnimatedInterpolation<number>;
}) {
  return (
    <Animated.View pointerEvents="none" style={[s.scrim, { opacity }]}>
      <View style={[s.shade, { height: solid }]} />
      {fade.map((alpha, i) => (
        <View key={i} style={[s.shade, s.band, { opacity: alpha }]} />
      ))}
    </Animated.View>
  );
}
const fade = Array.from({ length: 10 }, (_, i) => 1 - (i + 1) / 11);

type Frame = { x: number; width: number };

/** Daily and Trends. The selection slides along with the pages. */
function SegmentTabs({ mode, choose }: Tabs) {
  const [frames, setFrames] = useState<Partial<Record<HealthMode, Frame>>>({});
  const frame = frames[mode];
  const marker = useMarker(frame);
  const measure =
    (tab: HealthMode) =>
    ({ nativeEvent: { layout } }: LayoutChangeEvent) =>
      setFrames((all) =>
        all[tab]?.x === layout.x && all[tab]?.width === layout.width
          ? all
          : { ...all, [tab]: { x: layout.x, width: layout.width } },
      );
  return (
    <View accessibilityRole="tablist" style={s.segment}>
      {frame && (
        <Animated.View pointerEvents="none" style={[s.selected, marker]} />
      )}
      {tabOrder.map((tab) => (
        <Pressable
          key={tab}
          accessibilityRole="tab"
          accessibilityState={{ selected: mode === tab }}
          hitSlop={{ top: 6, bottom: 6 }}
          onLayout={measure(tab)}
          onPress={() => choose(tab)}
          // Until measured, the selected tab paints its own background.
          style={[s.tab, !frame && mode === tab && s.selectedTab]}
        >
          <Text
            maxFontSizeMultiplier={1.3}
            style={[s.tabText, mode !== tab && { color: c.muted }]}
          >
            {tab}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function useMarker(frame: Frame | undefined) {
  const reduced = useReducedMotion();
  const x = useRef(new Animated.Value(0)).current;
  const width = useRef(new Animated.Value(0)).current;
  const placed = useRef(false);
  useEffect(() => {
    if (!frame) return;
    if (!placed.current || reduced) {
      x.setValue(frame.x);
      width.setValue(frame.width);
      placed.current = true;
      return;
    }
    // Width cannot use the native driver, so both values run in JavaScript.
    const move = (value: Animated.Value, to: number) =>
      Animated.timing(value, {
        toValue: to,
        duration: 260,
        useNativeDriver: false,
      });
    const animation = Animated.parallel([
      move(x, frame.x),
      move(width, frame.width),
    ]);
    animation.start();
    return () => animation.stop();
  }, [frame?.x, frame?.width]);
  return { width, transform: [{ translateX: x }] };
}

const s = StyleSheet.create({
  bar: { position: "absolute", top: 0, left: 0, right: 0, zIndex: 1 },
  scrim: { position: "absolute", top: 0, left: 0, right: 0 },
  shade: { backgroundColor: c.background, opacity: 0.96 },
  band: { height: 4 },
  row: {
    position: "absolute",
    left: pad,
    right: pad,
    height: row,
    flexDirection: "row",
    alignItems: "center",
  },
  side: { flex: 1, flexBasis: 0, alignItems: "flex-start" },
  end: { alignItems: "flex-end" },
  logo: { width: 58, height: 38 },
  gear: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    marginRight: -8,
  },
  pressed: { opacity: 0.65 },
  icon: { width: 26, height: 26 },
  surface: {
    position: "absolute",
    backgroundColor: c.background,
    borderWidth: 1,
    borderColor: c.tileEdge,
    shadowColor: "#000",
    shadowOpacity: 0.6,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  capsule: { top: -4, bottom: -4, left: -4, right: -4, borderRadius: 14 },
  circle: { top: 0, left: 0, width: 44, height: 44, borderRadius: 22 },
  // The track sits on the page background, so it uses the panel color.
  segment: {
    flexDirection: "row",
    backgroundColor: c.panel,
    borderRadius: 10,
    padding: 2,
  },
  selected: {
    position: "absolute",
    top: 2,
    bottom: 2,
    left: 0,
    borderRadius: 8,
    backgroundColor: c.secondaryAction,
  },
  tab: {
    minHeight: 34,
    paddingHorizontal: 14,
    borderRadius: 8,
    justifyContent: "center",
  },
  selectedTab: { backgroundColor: c.secondaryAction },
  tabText: { color: c.text, fontWeight: "600", fontSize: 14 },
});
