import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { HorizonTabs } from "../OutcomePanel";

const meta = {
  title: "Report/HorizonTabs",
  component: HorizonTabs,
  args: { horizon: 1, onSelect: () => {} },
} satisfies Meta<typeof HorizonTabs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NextDay: Story = {};
export const SevenDays: Story = { args: { horizon: 7 } };
