import type { Preview } from "@storybook/react-native-web-vite";
import MockDate from "mockdate";
import { sb } from "storybook/test";
import type { ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";
import { colors } from "../src/colors";

// Page stories read fictional HealthKit data and keep check-ins in memory.
// See __mocks__ next to each replaced module.
sb.mock(import("@kingstinct/react-native-healthkit"));
sb.mock(import("expo-secure-store"));
sb.mock(import("../src/health/support.ts"));

// Whole-app pages scroll inside an iPhone-width frame of the window's height.
function Page({ children }: { children: ReactNode }) {
  const { height } = useWindowDimensions();
  return (
    <View style={{ height, width: "100%", maxWidth: 430 }}>{children}</View>
  );
}

// Match the app's dark panels at iPhone width. Reduced motion renders final
// animation states and a fixed date keeps "today" stable, so visual
// snapshots do not change between runs.
const preview: Preview = {
  tags: ["autodocs"],
  beforeEach() {
    MockDate.set(new Date(2026, 5, 12, 8));
    // Animated times frames with Date.now, so let it run from the fixed
    // morning. `new Date()` keeps returning 08:00 on 12 June.
    const start = Date.now();
    const real = performance.now();
    Date.now = () => start + (performance.now() - real);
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
    (Story, { parameters }) =>
      parameters.page ? (
        <Page>
          <Story />
        </Page>
      ) : (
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
