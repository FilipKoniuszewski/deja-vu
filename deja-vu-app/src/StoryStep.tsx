import type { ReactNode } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { colors as c } from "./colors";

const labelLine = 18;

/** One step on a rail: a colored node, its label and content. Shared by past days and the morning report. */
export function StoryStep({
  label,
  detail,
  color,
  last = false,
  children,
}: {
  label: string;
  /** Short text or a control at the end of the label line. */
  detail?: ReactNode;
  color: string;
  last?: boolean;
  children: ReactNode;
}) {
  const { fontScale } = useWindowDimensions();
  return (
    <View style={s.step}>
      <View style={s.rail}>
        {/* Center the node on the label's first line at every text size. */}
        <View style={[s.nodeLine, { height: labelLine * fontScale }]}>
          <View style={[s.node, { borderColor: color }]} />
        </View>
        {!last && <View style={s.line} />}
      </View>
      <View style={[s.body, !last && { paddingBottom: 18 }]}>
        <View style={s.head}>
          <Text accessibilityRole="header" style={[s.label, { color }]}>
            {label}
          </Text>
          {typeof detail === "string"
            ? !!detail && <Text style={s.detail}>{detail}</Text>
            : detail}
        </View>
        {children}
      </View>
    </View>
  );
}

/** Body text for a step. Figures between *asterisks* are bold and stay on one line. */
export function StoryText({ children }: { children: string }) {
  return (
    <Text style={s.text}>
      {children.split(/\*(.+?)\*/g).map((part, i) =>
        i % 2 ? (
          <Text key={i} style={{ fontWeight: "700" }}>
            {part.replace(/ /g, "\u00A0")}
          </Text>
        ) : (
          part
        ),
      )}
    </Text>
  );
}

const s = StyleSheet.create({
  step: { flexDirection: "row", gap: 12 },
  rail: { width: 14, alignItems: "center" },
  nodeLine: { justifyContent: "center" },
  node: { width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  line: { flex: 1, width: 2, backgroundColor: c.tileEdge },
  body: { flex: 1, gap: 6 },
  head: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  label: {
    flexShrink: 1,
    fontSize: 11,
    lineHeight: labelLine,
    letterSpacing: 1.2,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  detail: { color: c.muted, fontSize: 13, lineHeight: labelLine },
  text: { color: c.text, fontSize: 16, lineHeight: 24 },
});
