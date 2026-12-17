import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { OutcomePanel } from "../OutcomePanel";
import { report } from "./fixtures";

const meta = {
  title: "Report/OutcomePanel",
  component: OutcomePanel,
  args: { data: report(1), rates: "ready", onRetry: () => {} },
} satisfies Meta<typeof OutcomePanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ready: Story = {};
export const LoadingRestingHr: Story = { args: { rates: "loading" } };
export const RestingHrFailed: Story = { args: { rates: "failed" } };
