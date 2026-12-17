import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { reference } from "../../recall/__stories__/fixtures";
import { shiftDay } from "../dayNavigation";
import { DateNavigator } from "../DateNavigator";

// Storybook fixes the clock at the fictional reference date.
const meta = {
  title: "Health/DateNavigator",
  component: DateNavigator,
  args: { end: reference, current: reference, busy: false, onJump: () => {} },
} satisfies Meta<typeof DateNavigator>;

export default meta;
type Story = StoryObj<typeof meta>;

export const CurrentWeek: Story = {};
export const EarlierWeek: Story = {
  args: { end: shiftDay(reference, -14), current: shiftDay(reference, -16) },
};
export const Busy: Story = { args: { busy: true } };
