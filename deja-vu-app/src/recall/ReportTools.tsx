import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ImageSourcePropType,
} from "react-native";
import type { MorningCheckInState } from "../checkin/MorningCheckIn";
import { colors as c } from "../colors";

export const toolIcons = {
  edit: require("../../assets/icons/edit.png"),
  local: require("../../assets/icons/variability.png"),
  ai: require("../../assets/icons/sparkles.png"),
} as const;

export type ReportTool = {
  id: string;
  icon: ImageSourcePropType;
  label: string;
  /** Replaces the short label when the tool has a whole row. */
  wide: string;
  /** Full name for VoiceOver. */
  spoken: string;
  /** Set for a tool that reveals content below. */
  expanded?: boolean;
  disabled?: boolean;
  onPress: () => void;
};

/** One row of equal buttons below the report's main action. A single tool, or very large text, uses full-width labeled rows. */
export function ReportTools({ tools }: { tools: ReportTool[] }) {
  const { fontScale } = useWindowDimensions();
  const list = tools.length === 1 || fontScale > 1.3;
  return (
    // Remount when the layout changes. The check-in often renders alone first,
    // and a reused native view can keep its full-width padding in the row.
    <View
      key={list ? "list" : "row"}
      style={[s.tools, list && { flexDirection: "column" }]}
    >
      {tools.map((tool) => (
        <View key={tool.id} style={!list && s.column}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tool.spoken}
            accessibilityState={{
              expanded: tool.expanded,
              disabled: !!tool.disabled,
            }}
            disabled={tool.disabled}
            onPress={tool.onPress}
            style={({ pressed }) => [
              s.tool,
              list && s.listed,
              tool.expanded && s.active,
              (pressed || tool.disabled) && { opacity: 0.6 },
            ]}
          >
            <Image accessible={false} source={tool.icon} style={s.icon} />
            <Text style={s.label} numberOfLines={list ? undefined : 1}>
              {list ? tool.wide : tool.label}
            </Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

/** Today's check-in: edit a saved one, return to a skipped one or retry a failed read. */
export function checkInTool({
  entry,
  error,
  busy,
  edit,
  retry,
}: MorningCheckInState): ReportTool {
  const base = { id: "check-in", icon: toolIcons.edit, disabled: busy };
  if (error)
    return {
      ...base,
      label: "Retry",
      wide: "Retry check-in",
      spoken: "Retry reading your check-in",
      onPress: retry,
    };
  if (entry?.status === "saved")
    return {
      ...base,
      label: "Check-in",
      wide: `Check-in · Energy ${entry.scores.energy} · Rested ${entry.scores.rested}`,
      spoken: "Edit today’s morning check-in",
      onPress: edit,
    };
  return {
    ...base,
    label: "Check in",
    wide: "Check in now",
    spoken: "Check in now",
    onPress: edit,
  };
}

const s = StyleSheet.create({
  tools: { flexDirection: "row", gap: 8 },
  // Equal columns whatever the labels measure.
  column: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  tool: {
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 62,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: c.panel,
  },
  listed: {
    flexDirection: "row",
    minHeight: 48,
    gap: 8,
    paddingHorizontal: 12,
  },
  active: { backgroundColor: c.secondaryAction },
  icon: { width: 19, height: 19, tintColor: c.easier },
  label: { color: c.text, fontSize: 13, fontWeight: "600", flexShrink: 1 },
});
