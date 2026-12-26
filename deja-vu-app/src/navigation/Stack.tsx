import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Animated, PanResponder, StyleSheet, View } from "react-native";
import { colors } from "../colors";
import { useReducedMotion } from "../useReducedMotion";
import {
  dragGoesBack,
  dragProgress,
  enterEasing,
  exitEasing,
  popDuration,
  pushDuration,
} from "./motion";

// The base shifts less than the new screen and stays visible beside it, as in
// UIKit.
const parallax = 0.3;
const edge = 16;
// A stack nested in a pushed screen tells the outer one when it shows its own
// screen, so the left edge goes back one level instead of closing both.
const NestedOpen = createContext<((open: boolean) => void) | null>(null);

/**
 * Shows `top` over `base` like a navigation push. It enters from the right
 * edge while the base shifts left, and leaves the same way back. Dragging
 * from the left edge of `top` follows the finger and goes back on release.
 * `onBack` asks the parent to drop `top`. The base stays mounted underneath,
 * hidden from touches and assistive technologies.
 */
export function Stack({
  base,
  top,
  onBack,
}: {
  base: ReactNode;
  top: ReactNode;
  onBack: () => void;
}) {
  const open = top != null && top !== false;
  const kept = useRef<ReactNode>(null);
  if (open) kept.current = top;
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const progress = useRef(new Animated.Value(open ? 1 : 0)).current;
  const still = reduced || !width;
  const [nestedOpen, setNestedOpen] = useState(false);
  const reportOpen = useContext(NestedOpen);
  useEffect(() => {
    reportOpen?.(mounted);
    return () => reportOpen?.(false);
  }, [mounted, reportOpen]);

  useEffect(() => {
    if (!mounted) return;
    if (still) {
      progress.setValue(open ? 1 : 0);
      if (!open) setMounted(false);
      return;
    }
    const animation = Animated.timing(progress, {
      toValue: open ? 1 : 0,
      duration: open ? pushDuration : popDuration,
      easing: open ? enterEasing : exitEasing,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished && !open) setMounted(false);
    });
    return () => animation.stop();
  }, [open, mounted]);

  const latestBack = useRef(onBack);
  latestBack.current = onBack;
  const swipe = useMemo(() => {
    const settle = (back: boolean) =>
      Animated.timing(progress, {
        toValue: back ? 0 : 1,
        duration: 200,
        easing: enterEasing,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished || !back) return;
        setMounted(false);
        latestBack.current();
      });
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        width > 0 && g.dx > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderGrant: () => progress.stopAnimation(),
      onPanResponderMove: (_, g) =>
        progress.setValue(dragProgress(g.dx, width)),
      onPanResponderRelease: (_, g) => settle(dragGoesBack(g.dx, g.vx, width)),
      onPanResponderTerminate: () => settle(false),
    });
  }, [progress, width]);

  const shift = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -width * parallax],
  });
  const enter = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [width, 0],
  });
  return (
    <View
      style={s.fill}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
    >
      <Animated.View
        pointerEvents={mounted ? "none" : "auto"}
        aria-hidden={mounted}
        style={[s.fill, mounted && { transform: [{ translateX: shift }] }]}
      >
        {base}
        {mounted && (
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              s.dim,
              {
                opacity: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, 0.45],
                }),
              },
            ]}
          />
        )}
      </Animated.View>
      {mounted && (
        <Animated.View
          accessibilityViewIsModal
          // A closing screen ignores touches, so a drag cannot reopen it.
          pointerEvents={open ? "auto" : "none"}
          style={[
            StyleSheet.absoluteFill,
            s.top,
            !still && { transform: [{ translateX: enter }] },
          ]}
        >
          <NestedOpen.Provider value={setNestedOpen}>
            {open ? top : kept.current}
          </NestedOpen.Provider>
          {open && !still && !nestedOpen && (
            <View style={s.edge} {...swipe.panHandlers} />
          )}
        </Animated.View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, overflow: "hidden" },
  dim: { backgroundColor: "#000" },
  top: {
    backgroundColor: colors.background,
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 16,
    shadowOffset: { width: -4, height: 0 },
  },
  edge: { position: "absolute", left: 0, top: 0, bottom: 0, width: edge },
});
