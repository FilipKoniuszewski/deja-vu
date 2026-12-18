import type { Decorator } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { colors } from "../../colors";

/** Matches the Overview panel that holds these sections in the app. */
export const overviewPanel: Decorator = (Story) => (
  <View
    style={{ backgroundColor: colors.panel, padding: 18, borderRadius: 22 }}
  >
    <Story />
  </View>
);
