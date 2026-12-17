import { LayoutAnimation } from "react-native";
import { useReducedMotion } from "../useReducedMotion";

export function useReportMotion() {
  const reduced = useReducedMotion();
  return () => {
    if (!reduced)
      LayoutAnimation.configureNext({
        duration: 190,
        create: { type: "easeInEaseOut", property: "opacity" },
        update: { type: "easeInEaseOut" },
        delete: { type: "easeInEaseOut", property: "opacity" },
      });
  };
}
