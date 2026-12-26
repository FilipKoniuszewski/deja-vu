import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { useState } from "react";
import { HistoryView, QuickVote } from "../ReportHistory";
import type { Trends } from "../reportTrends";
import type { SavedReport, Vote } from "../store";
const sample: SavedReport = {
  id: "a",
  source: "ai",
  day: "2026-03-17",
  savedAt: Date.UTC(2026, 2, 17, 8, 15),
  text: "You rated your energy low despite strong motivation.\n\nOf the 5 workouts that felt harder than expected, 4 still left you satisfied.",
  model: "fictional",
  promptVersion: "C",
  vote: null,
};
const reports: SavedReport[] = [
  sample,
  {
    ...sample,
    id: "b",
    savedAt: sample.savedAt - 3600000,
    vote: "Useful",
    text: "You felt less rested on 4 of 6 paired mornings after high-load days.",
  },
];
function Preview({
  empty = false,
  trends,
}: {
  empty?: boolean;
  trends?: Trends;
}) {
  const [list, set] = useState(empty ? [] : reports);
  const [useful, filter] = useState(false);
  return (
    <HistoryView
      trends={trends}
      reports={list.filter((r) => !useful || r.vote === "Useful")}
      useful={useful}
      filter={filter}
      choose={async (id, vote) =>
        set((old) => old.map((r) => (r.id === id ? { ...r, vote } : r)))
      }
      remove={(id) => set((old) => old.filter((r) => id && r.id !== id))}
    />
  );
}
export default { title: "Report/History", component: Preview } satisfies Meta<
  typeof Preview
>;
export const Versions: StoryObj<typeof Preview> = {};
export const Empty: StoryObj<typeof Preview> = { args: { empty: true } };

export const RecentReports: StoryObj<typeof Preview> = {
  args: {
    trends: {
      id: sample.id,
      days: 14,
      training: 12,
      recovery: 9,
      memories: 5,
      repeats: 2,
      checked: 11,
      filtered: 1,
      comparison: { completed: 8, deadline: 2, failed: 1 },
      withTopic: 9,
      distinctTopics: 4,
      bothSourced: 7,
      additionalDates: 4,
    },
  },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getAllByText(/17 Mar 2026/)[0]);
    await canvas.findByText(/4 topics across 9 reports/);
    await canvas.findByText(/8 of 11 tracked reports.*4 of 7 reports/);
  },
};

export const Feedback: StoryObj<typeof Preview> = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getAllByText(/17 Mar 2026/)[0]);
    for (const name of ["Useful", "Not useful", "Dismiss"]) {
      await expect(
        canvas.getAllByRole("button", { name }).at(-1),
      ).toBeVisible();
    }
  },
};

function DailyQuestion() {
  const [vote, setVote] = useState<Vote | null>(null);
  return <QuickVote vote={vote} choose={async (value) => setVote(value)} />;
}
/** Below today's report, a vote turns into a thank-you that leaves on its own. */
export const DailyFeedback: StoryObj<typeof Preview> = {
  render: () => <DailyQuestion />,
};
export const DailyFeedbackLeaves: StoryObj<typeof Preview> = {
  render: () => <DailyQuestion />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Useful" }));
    await canvas.findByText("Thanks, noted");
    await waitFor(
      () => expect(canvas.queryByText(/Thanks|useful/i)).toBeNull(),
      { timeout: 4000 },
    );
  },
};
