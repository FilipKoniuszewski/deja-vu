import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { MatchedWorkoutList } from "../SimilarMornings";
import { workouts } from "./fixtures";

const meta = {
  title: "Report/MatchedWorkoutList",
  component: MatchedWorkoutList,
  args: { sessions: workouts, failed: false, onRetry: () => {} },
} satisfies Meta<typeof MatchedWorkoutList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Workouts: Story = {};
export const Loading: Story = { args: { sessions: null } };
export const NoWorkouts: Story = { args: { sessions: [] } };
export const Unavailable: Story = { args: { failed: true } };
