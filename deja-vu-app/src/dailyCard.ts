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
  // Today's report and an earlier day share this shell. The top edge sets the
  // tone: orange for now, blue for earlier.
  report: {
    backgroundColor: c.background,
    borderRadius: 20,
    padding: 18,
    gap: 16,
    borderWidth: 1,
    borderColor: c.tileEdge,
    borderTopWidth: 3,
    borderTopColor: c.accent,
  },
  kicker: {
    color: c.accentText,
    fontSize: 11,
    letterSpacing: 1.2,
    fontWeight: "700",
  },
  title: { color: c.text, fontSize: 21, lineHeight: 27, fontWeight: "700" },
});
