import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { OutcomeDetail } from "../OutcomePanel";
import {
  DayComparison,
  MatchedWorkoutList,
  MatchRow,
} from "../SimilarMornings";
import { matches, reference, report, workouts } from "./fixtures";

const meta = {
  title: "Report/MatchRow",
  component: MatchRow,
  args: {
    match: matches[0],
    workouts: [{ label: "Running" }],
    shown: false,
    onToggle: () => {},
  },
} satisfies Meta<typeof MatchRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OneWorkout: Story = {};
export const SeveralWorkouts: Story = {
  args: { workouts: [{ label: "Cycling" }, { label: "Strength" }] },
};
export const NoWorkouts: Story = { args: { workouts: [] } };
export const LoadingWorkouts: Story = { args: { workouts: undefined } };
/** The expanded day: differences, workouts and what followed. */
export const Expanded: Story = {
  args: {
    shown: true,
    workouts: [{ label: "Cycling" }, { label: "Running" }],
    children: (
      <>
        <DayComparison reference={reference} match={matches[0]} />
        <MatchedWorkoutList
          sessions={workouts}
          failed={false}
          onRetry={() => {}}
        />
        <OutcomeDetail ratesReady row={report(1).rows[0]} horizon={1} />
      </>
    ),
  },
};
