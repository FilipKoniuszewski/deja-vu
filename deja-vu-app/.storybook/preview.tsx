import type { Preview } from "@storybook/react-native-web-vite";
import MockDate from "mockdate";
import { View } from "react-native";
import { colors } from "../src/colors";

// Match the app's dark panels at iPhone width. Reduced motion renders final
// animation states and a fixed clock keeps "today" stable, so visual
// snapshots do not change between runs.
const preview: Preview = {
  tags: ["autodocs"],
  beforeEach() {
    MockDate.set(new Date(2026, 5, 12, 8));
    return () => MockDate.reset();
  },
  parameters: {
    layout: "fullscreen",
    backgrounds: {
      options: { app: { name: "App", value: colors.background } },
    },
    chromatic: { prefersReducedMotion: "reduce" },
    controls: { expanded: true },
  },
  initialGlobals: { backgrounds: { value: "app" } },
  decorators: [
    (Story) => (
      <View
        style={{
          backgroundColor: colors.background,
          padding: 16,
          width: "100%",
          maxWidth: 422,
        }}
      >
        <Story />
      </View>
    ),
  ],
};

export default preview;
