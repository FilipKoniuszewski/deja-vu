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
  canStartBackSwipe,
  dragGoesBack,
  dragProgress,
  enterEasing,
  exitEasing,
  popDuration,
  pushDuration,
  swipeDistance,
} from "./motion";

// The base shifts less than the new screen and stays visible beside it, as in
// UIKit.
const parallax = 0.3;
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
  }, [open, mounted, still, progress]);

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
    let startX = Infinity;
    return PanResponder.create({
      onStartShouldSetPanResponderCapture: ({ nativeEvent }) => {
        startX =
          nativeEvent.touches.length === 1 ? nativeEvent.pageX : Infinity;
        return false;
      },
      onMoveShouldSetPanResponderCapture: (_, g) =>
        g.numberActiveTouches === 1 && canStartBackSwipe(startX, g.dx, g.dy),
      onPanResponderGrant: () => {
        if (!reduced) progress.stopAnimation();
      },
      onPanResponderMove: (_, g) => {
        if (!reduced)
          progress.setValue(dragProgress(swipeDistance(startX, g), width));
      },
      onPanResponderRelease: (_, g) => {
        const back = dragGoesBack(swipeDistance(startX, g), g.vx, width);
        if (!reduced) settle(back);
        else if (back) latestBack.current();
      },
      onPanResponderTerminate: () => {
        if (!reduced) settle(false);
      },
    });
  }, [progress, width, reduced]);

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
          {...(open && width > 0 && !nestedOpen ? swipe.panHandlers : {})}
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
});
