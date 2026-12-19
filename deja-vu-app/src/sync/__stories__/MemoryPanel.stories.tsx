import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { colors } from "../../colors";
import { MemoryPanel } from "../MemoryPanel";

const meta = {
  title: "Settings/Semantic memory",
  component: MemoryPanel,
  args: { state: { mode: "off" }, disabled: false, live: true, run: () => {} },
  decorators: [
    (Story) => (
      <View
        style={{ backgroundColor: colors.panel, padding: 16, maxWidth: 360 }}
      >
        <Story />
      </View>
    ),
  ],
} satisfies Meta<typeof MemoryPanel>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Off: Story = {};
export const Preview: Story = {
  args: {
    live: false,
    state: { mode: "off", count: 3, empty: 1, late: 2, skipped: 1 },
  },
};
export const Confirm: Story = {
  args: {
    state: {
      mode: "off",
      count: 4,
      includedEdits: ["2026-12-18"],
      late: 1,
      excludedLate: ["2026-12-17"],
    },
  },
};
export const Empty: Story = { args: { state: { mode: "off", count: 0 } } };
export const Counting: Story = {
  args: { state: { mode: "off", task: "count" } },
};
export const Importing: Story = {
  args: { state: { mode: "on", task: "resume", confirmed: 16 } },
};
export const Imported: Story = {
  args: { state: { mode: "on", confirmed: 4 } },
};
export const Interrupted: Story = {
  args: { state: { mode: "on", error: true } },
};
export const Removing: Story = {
  args: { state: { mode: "removing", task: "withdraw" } },
};
export const Pending: Story = {
  args: { state: { mode: "removing", error: true } },
};
export const Unavailable: Story = { args: { state: { mode: "unavailable" } } };
