import { View } from "react-native";
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { userEvent, within } from "storybook/test";
import { DayMetrics } from "../HealthPanel";
import { overviewPanel } from "./panel";

const day = {
  date: +new Date(2026, 5, 12),
  minutes: 452,
  hrv: 64,
  resting: 49,
  partial: false,
  sleeping: 53,
  baseline: { minutes: 431, hrv: 59.4, resting: 50.2 },
};

const meta = {
  title: "Overview/DayMetrics",
  component: DayMetrics,
  decorators: [overviewPanel],
  args: { day },
} satisfies Meta<typeof DayMetrics>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Typical: Story = {};
/** Tapping the strip shows the previous averages and sleeping HR. */
export const Averages: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /^Sleep / }));
  },
};
/** The sleep window is still open, so HRV is not compared yet. */
export const PartialHrv: Story = { args: { day: { ...day, partial: true } } };
export const NoSleepData: Story = {
  args: { day: { ...day, minutes: null, sleeping: null } },
};
export const MissingReadings: Story = {
  args: { day: { ...day, hrv: null, resting: null, sleeping: null } },
};
/** A new user without a 28-day history sees values without comparisons. */
export const NoBaseline: Story = {
  args: {
    day: { ...day, baseline: { minutes: null, hrv: null, resting: null } },
  },
};

export const Narrow: Story = {
  render: ({ day }) => (
    <View style={{ width: 236 }}>
      <DayMetrics day={{ ...day, minutes: 615, hrv: 101, resting: 54 }} />
    </View>
  ),
};
