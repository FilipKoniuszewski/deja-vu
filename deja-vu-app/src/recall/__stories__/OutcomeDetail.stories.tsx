import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { OutcomeDetail } from "../OutcomePanel";
import { report } from "./fixtures";

const meta = {
  title: "Report/OutcomeDetail",
  component: OutcomeDetail,
  args: { row: report(1).rows[0], horizon: 1, ratesReady: true },
} satisfies Meta<typeof OutcomeDetail>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NextMorning: Story = {};
export const ThreeDaysLater: Story = {
  args: { row: report(3).rows[0], horizon: 3 },
};
export const RestingHrPending: Story = { args: { ratesReady: false } };
