import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { reference } from "../../recall/__stories__/fixtures";
import { monthStart, shiftDay } from "../dayNavigation";
import { DayCalendar, WeekArrow } from "../DateNavigator";

// Storybook fixes the clock at the fictional reference date. The arrows sit at
// both ends of the week strip; the calendar opens from the day title.
function Navigator({
  end,
  current,
  busy,
  calendar,
}: {
  end: number;
  current: number;
  busy: boolean;
  calendar: boolean;
}) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
      <WeekArrow
        back
        end={end}
        current={current}
        busy={busy}
        onJump={() => {}}
      />
      <WeekArrow end={end} current={current} busy={busy} onJump={() => {}} />
      <DayCalendar
        month={calendar ? monthStart(current) : null}
        current={current}
        onMonth={() => {}}
        onJump={() => {}}
      />
    </View>
  );
}

const meta = {
  title: "Health/DateNavigator",
  component: Navigator,
  args: { end: reference, current: reference, busy: false, calendar: false },
} satisfies Meta<typeof Navigator>;

export default meta;
type Story = StoryObj<typeof meta>;

export const CurrentWeek: Story = {};
export const EarlierWeek: Story = {
  args: { end: shiftDay(reference, -14), current: shiftDay(reference, -16) },
};
export const Busy: Story = { args: { busy: true } };
export const Calendar: Story = { args: { calendar: true } };
