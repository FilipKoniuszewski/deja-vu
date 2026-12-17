import type { Preview } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { colors } from "../src/colors";

// Match the app's dark panels at iPhone width. Reduced motion renders final
// animation states so visual snapshots stay stable.
const preview: Preview = {
  tags: ["autodocs"],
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
