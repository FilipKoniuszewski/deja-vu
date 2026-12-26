import { resetStore } from "../../__stories__/fictionalHealth";
import { historyDays } from "../../training/match";
import { shiftDay } from "../dayNavigation";
import { readWorkouts, trainingIndex } from "../workouts";
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { screen, userEvent } from "storybook/test";
import { workouts } from "../../recall/__stories__/fixtures";
import { DayWorkouts } from "../HealthPanel";
import { WorkoutCard, WorkoutSummary } from "../WorkoutCard";
import { View } from "react-native";
import { colors } from "../../colors";
import { overviewPanel } from "./panel";

const stamp = "2026-05-10T19:10:00.000Z";
const minutes = (...values: number[]) => values.map((m) => m * 60_000);

const meta = {
  title: "Overview/DayWorkouts",
  component: DayWorkouts,
  decorators: [overviewPanel],
  args: {
    sessions: workouts,
    // The app renders WorkoutCard, which reads these from the device.
    children: (session, inset) => (
      <WorkoutSummary
        session={session}
        inset={inset}
        totals={session.cycling ? minutes(9, 31, 28, 15, 7) : undefined}
        entry={
          session.cycling
            ? {
                version: 2,
                status: "saved",
                satisfaction: "Satisfied",
                difficulty: "As expected",
                note: "",
                recordedAt: stamp,
                updatedAt: stamp,
              }
            : null
        }
        similar={session.cycling ? 5 : 0}
        busy={false}
        onOpen={() => {}}
        onRate={() => {}}
        onSkip={() => {}}
      />
    ),
  },
} satisfies Meta<typeof DayWorkouts>;

export default meta;
type Story = StoryObj<typeof meta>;

export const TwoWorkouts: Story = {};
export const OneWorkout: Story = { args: { sessions: workouts.slice(0, 1) } };
/** Inside an earlier day's card, where the cards step up to the panel color. */
export const EarlierDay: Story = {
  args: { heading: null },
  decorators: [
    (Story) => (
      <View style={{ backgroundColor: colors.background, padding: 14 }}>
        <Story />
      </View>
    ),
  ],
};
export const NoWorkouts: Story = { args: { sessions: [] } };
export const Unavailable: Story = { args: { sessions: null } };

export const SimilarWorkouts: Story = {
  beforeEach: () => resetStore(),
  loaders: [
    async () => {
      const day = +new Date(2026, 5, 6);
      const [days, index] = await Promise.all([
        readWorkouts(day, new Date(shiftDay(day, 1) - 1), true),
        trainingIndex(
          shiftDay(day, -historyDays),
          day,
          new AbortController().signal,
        ),
      ]);
      return { sessions: days.get(day), index };
    },
  ],
  render: (_, { loaded: { sessions, index } }) => (
    <DayWorkouts sessions={sessions}>
      {(item) => (
        <WorkoutCard
          session={item}
          today={sessions}
          index={index}
          totals={undefined}
        />
      )}
    </DayWorkouts>
  ),
  play: async ({ canvas }) => {
    await canvas.findByText(/like this/);
  },
};

export const EarlierRatings: Story = {
  ...SimilarWorkouts,
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByText(/like this/));
    await userEvent.click(await screen.findByText(/See 6 closest runs/));
    await screen.findAllByText(/Energy .*Soreness .*Motivation .*Rested /);
  },
};
