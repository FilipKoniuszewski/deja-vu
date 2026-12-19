import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { MorningReportCard } from "../SimilarMornings";

const preview = {
  headline: "8 similar mornings",
  workoutSummary: "14 workouts across 7 days",
  training:
    "2 of the 3 hard workouts you rated felt harder than expected. You were satisfied with both.",
  recovery:
    "After days with multiple recorded workouts, you felt less rested the next morning in 4 of 4 comparisons.",
  averageHrv: "−4 ms",
  nextVsPrior: "0%",
  baseline: { count: 3, before: 5, after: 0 },
};

const meta = {
  title: "Report/MorningReportCard",
  component: MorningReportCard,
  args: {
    preview,
    failed: false,
    busy: false,

    onSearch: () => {},
  },
} satisfies Meta<typeof MorningReportCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ready: Story = {};
export const Saved: Story = {
  args: {
    ai: {
      status: "changed",
      restoredAt: +new Date(2026, 5, 12, 8, 35),
      text: "You slept 6 h 5 min. Your energy was low despite strong motivation.\n\nOn a similar morning, you went for an easy ride and felt more rested the next day.",
      regenerate: () => {},
    },
  },
};
export const Searching: Story = { args: { preview: undefined, busy: true } };
export const SearchFailed: Story = {
  args: { preview: undefined, failed: true },
};
export const NoComparableMornings: Story = {
  args: { preview: { headline: "No comparable mornings yet." } },
};
