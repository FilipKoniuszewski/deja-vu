import { StyleSheet, View } from "react-native";
import { colors } from "./colors";

const rotation = {
  left: "90deg",
  right: "-90deg",
  down: "0deg",
  up: "180deg",
};

type Props = ({ expanded: boolean } | { direction: "left" | "right" }) & {
  color?: string;
};

export function Chevron(props: Props) {
  const direction =
    "direction" in props ? props.direction : props.expanded ? "up" : "down";
  return (
    <View
      style={[s.box, { transform: [{ rotate: rotation[direction] }] }]}
      accessible={false}
      pointerEvents="none"
    >
      <View style={[s.mark, { borderColor: props.color ?? colors.muted }]} />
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
  // Center the visible V in the box before rotating the entire icon.
  mark: {
    top: -2,
    transform: [{ rotate: "45deg" }],
    width: 8,
    height: 8,
    borderRightWidth: 1.5,
    borderBottomWidth: 1.5,
  },
});
