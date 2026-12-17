import { StyleSheet } from "react-native";
import { colors as c } from "./colors";

export const dailyCard = StyleSheet.create({
  card: {
    backgroundColor: c.background,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
    minHeight: 60,
    gap: 8,
  },
});
