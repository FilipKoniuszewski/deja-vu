import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { DailySummary } from "../DailySummary";

const meta = {
  title: "Report/DailySummary",
  component: DailySummary,
  args: { failed: false },
} satisfies Meta<typeof DailySummary>;

export default meta;
type Story = StoryObj<typeof meta>;

const counts = {
  headline: "8 similar mornings",
  workoutSummary: "14 workouts across 7 days",
};

export const Local: Story = {
  args: {
    preview: {
      ...counts,
      training:
        "2 of the 3 hard workouts you rated felt harder than expected. You were satisfied with both.",
      recovery:
        "After days with multiple recorded workouts, you felt less rested the next morning in 4 of 4 comparisons. Your HRV was lower the next morning in 3 of 3 comparisons.",
      averageHrv: "−4 ms",
      nextVsPrior: "0%",
      baseline: { count: 3, before: 5, after: 0 },
    },
  },
};

// Adapted from the fictional doubles trial. The coverage row already counts days and workouts.
export const FictionalVariantC: Story = {
  args: {
    preview: {
      ...counts,
      training:
        "You’re keen to train this morning, but your energy is low. Of the 13 workouts you rated, 8 felt as expected and 5 felt harder.",
      recovery:
        "After days with two or more workouts, your HRV rose even as you felt less rested in 3 of the 6 mornings with both measures recorded.",
    },
  },
};

export const TwoWorkoutsOnOneDay: Story = {
  args: {
    preview: {
      headline: "3 similar mornings",
      workoutSummary: "You logged 2 workouts on 1 of those days.",
    },
  },
};

export const MissingWorkoutData: Story = {
  args: {
    preview: {
      headline: counts.headline,
      recovery: "Your HRV was higher the next morning in 3 of 3 comparisons.",
      averageHrv: "+6 ms",
    },
  },
};

export const NoMatches: Story = {
  args: { preview: { headline: "No close matches among 6 earlier mornings." } },
};

export const NoComparableMornings: Story = {
  args: { preview: { headline: "No comparable mornings yet." } },
};

export const NoRecordedWorkouts: Story = {
  args: {
    preview: {
      headline: "3 similar mornings",
      workoutSummary: "No workouts were found on those days.",
    },
  },
};

export const Loading: Story = { args: {} };

export const RefreshFailed: Story = {
  args: { ...Local.args, failed: true },
};

export const SharedComparisons: Story = {
  args: {
    preview: {
      headline: "8 similar mornings",
      workoutSummary: "8 workouts across 8 days",
      recovery:
        "After days with one recorded workout, your HRV rose and you felt less rested in 3 of 6 comparisons with both measures.",
      averageHrv: "+1.6 ms",
      hrvPairCount: 7,
    },
  },
};

export const Generating: Story = {
  args: { ...Local.args, ai: { status: "loading", regenerate: () => {} } },
};
export const AIReport: Story = {
  args: {
    ...Local.args,
    ai: {
      status: "ready",
      text: "You logged 6 h 5 min of sleep. Your energy was low despite strong motivation.\n\nYou found 2 of 3 rated hard workouts harder than expected. You felt less rested on 4 of 4 paired mornings after multiple-workout days.",
      regenerate: () => {},
    },
  },
};
export const Edited: Story = {
  args: { ...Local.args, ai: { status: "changed", regenerate: () => {} } },
};
export const Offline: Story = {
  args: { ...Local.args, ai: { status: "offline", regenerate: () => {} } },
};
export const Rejected: Story = {
  args: { ...Local.args, ai: { status: "rejected", regenerate: () => {} } },
};
export const LimitReached: Story = {
  args: { ...Local.args, ai: { status: "limit", regenerate: () => {} } },
};

export const UnsavedReport: Story = {
  args: {
    ...Local.args,
    ai: {
      status: "ready",
      text: "You felt more rested in 3 of 5 comparisons.",
      unsaved: true,
      regenerate: () => {},
    },
  },
};

export const Restored: Story = {
  args: {
    ...Local.args,
    ai: {
      ...AIReport.args!.ai!,
      status: "changed",
      restoredAt: +new Date(2026, 5, 12, 8, 35),
    },
  },
};
