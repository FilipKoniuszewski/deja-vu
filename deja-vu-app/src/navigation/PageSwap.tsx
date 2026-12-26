import {
  createContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Animated, StyleSheet, View } from "react-native";
import { useReducedMotion } from "../useReducedMotion";
import { enterEasing, swapDirection, swapDuration } from "./motion";

// Both pages remain mounted during the slide, but only one is active.
export const PageActive = createContext(true);

type Leaving = {
  page: string;
  node: ReactNode;
  direction: 1 | -1;
  shift: number;
  progress: Animated.Value;
};

/**
 * Replaces one page with another sideways. A page later in `order` enters
 * from the right and an earlier one from the left. The previous page stays
 * rendered, without touches or accessibility, until it has left.
 */
export function PageSwap({
  page,
  order,
  gap = 0,
  shift = 0,
  children,
}: {
  page: string;
  order: readonly string[];
  /** Space beside the page, so a sliding page clears the screen edge. */
  gap?: number;
  /** Keeps the leaving page in place when the parent scrolled for the new one. */
  shift?: number;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const [current, setCurrent] = useState(page);
  const [leaving, setLeaving] = useState<Leaving | null>(null);
  const shown = useRef({ page, node: children });
  // Decide during render, so the previous page keeps its mounted instance
  // instead of being unmounted for one commit and mounted again.
  if (current !== page) {
    const before = shown.current;
    setCurrent(page);
    setLeaving(
      reduced || !width
        ? null
        : {
            page: before.page,
            node: before.node,
            direction: swapDirection(order, before.page, page),
            shift,
            progress: new Animated.Value(0),
          },
    );
  }
  useLayoutEffect(() => {
    shown.current = { page, node: children };
  });
  useEffect(() => {
    if (!leaving) return;
    const animation = Animated.timing(leaving.progress, {
      toValue: 1,
      duration: swapDuration,
      easing: enterEasing,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      // A newer switch may already have replaced this leaving page.
      if (finished) setLeaving((now) => (now === leaving ? null : now));
    });
    return () => animation.stop();
  }, [leaving]);

  const distance = width + gap;
  const travel = (progress: Animated.Value, from: number, to: number) =>
    progress.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
  return (
    <View onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      {leaving && (
        <Animated.View
          key={leaving.page}
          pointerEvents="none"
          aria-hidden
          style={[
            s.leaving,
            {
              transform: [
                { translateY: leaving.shift },
                {
                  translateX: travel(
                    leaving.progress,
                    0,
                    -leaving.direction * distance,
                  ),
                },
              ],
            },
          ]}
        >
          <PageActive value={false}>{leaving.node}</PageActive>
        </Animated.View>
      )}
      <Animated.View
        key={page}
        style={
          leaving && {
            transform: [
              {
                translateX: travel(
                  leaving.progress,
                  leaving.direction * distance,
                  0,
                ),
              },
            ],
          }
        }
      >
        <PageActive value={true}>{children}</PageActive>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  leaving: { position: "absolute", top: 0, left: 0, right: 0 },
});
