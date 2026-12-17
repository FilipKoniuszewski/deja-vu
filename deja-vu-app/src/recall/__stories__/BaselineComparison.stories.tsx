import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { BaselineComparison } from "../BaselineComparison";
import { report } from "./fixtures";

const meta = {
  title: "Report/BaselineComparison",
  component: BaselineComparison,
  args: { rows: report(1).rows, horizon: 1 },
} satisfies Meta<typeof BaselineComparison>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NextMorning: Story = {};
export const SevenDaysLater: Story = {
  args: { rows: report(7).rows, horizon: 7 },
};
export const TooFewBaselines: Story = {
  args: { rows: report(1).rows.slice(0, 2) },
};
