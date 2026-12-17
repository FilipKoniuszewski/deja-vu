import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Chevron } from "../Chevron";
import { colors } from "../colors";

const meta = {
  title: "Shared/Chevron",
  component: Chevron,
} satisfies Meta<typeof Chevron>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Collapsed: Story = { args: { expanded: false } };
export const Expanded: Story = { args: { expanded: true } };
export const Back: Story = {
  args: { direction: "left", color: colors.accentText },
};
export const Forward: Story = {
  args: { direction: "right", color: colors.accentText },
};
