import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { recoverySummary } from "../recovery";
import { RecoveryByLoad } from "../RecoveryPanel";
import { loads, report, scores } from "./fixtures";

const meta = {
  title: "Report/RecoveryByLoad",
  component: RecoveryByLoad,
  args: { summary: recoverySummary(report(1), scores, loads), horizon: 1 },
} satisfies Meta<typeof RecoveryByLoad>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NextMorning: Story = {};
export const ThreeDaysLater: Story = {
  args: { summary: recoverySummary(report(3), scores, loads), horizon: 3 },
};
