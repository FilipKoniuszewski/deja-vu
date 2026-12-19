import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { useState } from "react";
import { userEvent, within } from "storybook/test";
import { recoverySummary } from "../recovery";
import { TrainingOutcomesView } from "../TrainingOutcomes";
import { loads, matches, notes, report, scores, sessions } from "./fixtures";

const recovery = (withLoads = false) => ({
  scores,
  notes,
  summary: recoverySummary(report(1), scores, withLoads ? loads : undefined),
  loading: false,
  onRetry: () => {},
});

const meta = {
  title: "Report/TrainingOutcomes",
  component: TrainingOutcomesView,
  args: {
    matches,
    nextDay: report(1),
    report: report(1),
    // The app renders the full day here. Stories keep the memory cards alone.
    renderDay: () => null,
    rates: "ready",
    onRetry: () => {},
    sessions,
    loads: undefined,
    recovery: recovery(),
    analysis: false,
    mode: "By count",
    onAnalysis: () => {},
    onMode: () => {},
    onRetrySessions: () => {},
    onRetryLoads: () => {},
  },
  // Keep the toggle and tabs usable while args set the starting state.
  render: function Interactive(args) {
    const [analysis, setAnalysis] = useState(args.analysis);
    const [mode, setMode] = useState(args.mode);
    const byLoad = analysis && mode === "By load";
    return (
      <TrainingOutcomesView
        {...args}
        analysis={analysis}
        mode={mode}
        onAnalysis={setAnalysis}
        onMode={setMode}
        recovery={byLoad && args.loads ? recovery(true) : args.recovery}
      />
    );
  },
} satisfies Meta<typeof TrainingOutcomesView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Report: Story = {};
export const Preparing: Story = { args: { sessions: undefined } };
export const SomeDataFailed: Story = { args: { sessions: null } };
export const ByCount: Story = { args: { analysis: true } };
export const ByIntensity: Story = {
  args: { analysis: true, mode: "By intensity" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "View details" }));
  },
};
export const ByLoad: Story = {
  args: { analysis: true, mode: "By load", loads },
};
export const ComparingLoads: Story = {
  args: { analysis: true, mode: "By load" },
};
export const LoadsFailed: Story = {
  args: { analysis: true, mode: "By load", loads: null },
};
export const WorkoutsFailed: Story = {
  args: { analysis: true, sessions: null },
};
export const SevenDaysLater: Story = {
  args: { report: report(7), analysis: true },
};

export const LaterByLoad: Story = {
  args: { analysis: true, mode: "By load", loads, report: report(3) },
};
