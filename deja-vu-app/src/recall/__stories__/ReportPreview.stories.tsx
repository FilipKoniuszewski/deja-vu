import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { ReportPreview } from "../ReportPreview";
import { observations } from "./fixtures";

const meta = {
  title: "Report/ReportPreview",
  component: ReportPreview,
  args: { observations: observations(1), horizon: 1 },
} satisfies Meta<typeof ReportPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NextMorning: Story = {};
export const ThreeDaysLater: Story = {
  args: { observations: observations(3), horizon: 3 },
};
export const NotEnoughComparisons: Story = { args: { observations: [] } };
