import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { expect, userEvent, within } from "storybook/test";
import { useState } from "react";
import { HistoryView } from "../ReportHistory";
import type { SavedReport } from "../store";
const sample: SavedReport = {
  id: "a",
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
function Preview({ empty = false }) {
  const [list, set] = useState(empty ? [] : reports);
  const [useful, filter] = useState(false);
  return (
    <HistoryView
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
