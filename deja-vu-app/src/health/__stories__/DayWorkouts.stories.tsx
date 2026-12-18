import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { WorkoutFeedback } from "../../checkin/WorkoutCheckIn";
import { workouts } from "../../recall/__stories__/fixtures";
import { DayWorkouts } from "../HealthPanel";
import { HeartButton } from "../WorkoutHeart";
import { overviewPanel } from "./panel";

const stamp = "2026-05-10T19:10:00.000Z";

const meta = {
  title: "Overview/DayWorkouts",
  component: DayWorkouts,
  decorators: [overviewPanel],
  args: {
    sessions: workouts,
    // The app renders the heart rate sheet and check-in containers here.
    children: (session) => (
      <>
        <HeartButton session={session} onPress={() => {}} />
        <WorkoutFeedback
          session={session}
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
          busy={false}
          error={false}
          onRetry={() => {}}
          onEdit={() => {}}
          onSkip={() => {}}
        />
      </>
    ),
  },
} satisfies Meta<typeof DayWorkouts>;

export default meta;
type Story = StoryObj<typeof meta>;

export const TwoWorkouts: Story = {};
export const OneWorkout: Story = { args: { sessions: workouts.slice(0, 1) } };
export const NoWorkouts: Story = { args: { sessions: [] } };
export const Unavailable: Story = { args: { sessions: null } };
