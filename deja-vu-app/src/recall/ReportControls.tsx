import { useEffect, useRef } from "react";
import {
  AccessibilityInfo,
  LayoutAnimation,
  StyleSheet,
  View,
} from "react-native";
import { colors as c } from "../colors";

export function useReportMotion() {
  const reduced = useRef(true);
  useEffect(() => {
    let active = true;
    const update = (enabled: boolean) => {
      if (active) reduced.current = enabled;
    };
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      update,
    );
    AccessibilityInfo.isReduceMotionEnabled().then(update, () => update(true));
    return () => {
      active = false;
      sub.remove();
    };
  }, []);
  return () => {
    if (!reduced.current)
      LayoutAnimation.configureNext({
        duration: 190,
        create: { type: "easeInEaseOut", property: "opacity" },
        update: { type: "easeInEaseOut" },
        delete: { type: "easeInEaseOut", property: "opacity" },
      });
  };
}

export function Chevron({ direction }: { direction: "up" | "down" | "right" }) {
  return (
    <View style={s.box} accessible={false}>
      <View
        style={[
          s.mark,
          {
            transform: [
              {
                rotate:
                  direction === "down"
                    ? "45deg"
                    : direction === "up"
                      ? "225deg"
                      : "-45deg",
              },
            ],
          },
        ]}
      />
    </View>
  );
}

const s = StyleSheet.create({
  box: {
    width: 20,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  mark: {
    width: 9,
    height: 9,
    borderRightWidth: 1.75,
    borderBottomWidth: 1.75,
    borderColor: c.muted,
  },
});
