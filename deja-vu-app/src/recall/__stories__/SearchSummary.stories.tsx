import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { useState } from "react";
import { morningReport } from "../morningReport";
import { HorizonTabs } from "../OutcomePanel";
import type { Horizon } from "../outcomes";
import { recoverySummary } from "../recovery";
import { SearchSummary } from "../SimilarMornings";
import { TrainingOutcomesView } from "../TrainingOutcomes";
import {
  matches,
  notes,
  reference,
  report,
  scores,
  search,
  sessions,
} from "./fixtures";

const workouts = new Map(
  sessions.map((s) => [s.start - 10 * 3600000, [s]] as const),
);

// The sheet header is the list header in a page sheet on iPhone.
const meta = {
  title: "Report/SearchSummary",
  component: SearchSummary,
  args: {
    day: { date: reference, hrv: 61, minutes: 432 },
    result: search,
    loading: false,
    failed: false,
    onRetry: () => {},
    showOutcomes: false,
    onOutcomes: () => {},
    summary: morningReport(report(1), workouts, true),
    showMornings: false,
    onMornings: () => {},
  },
} satisfies Meta<typeof SearchSummary>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Matches: Story = {};
export const Searching: Story = { args: { result: null, loading: true } };
export const HistoryFailed: Story = { args: { result: null, failed: true } };
export const NoCloseMatches: Story = {
  args: { result: { ...search, matches: [] } },
};
export const NoComparableMornings: Story = {
  args: { result: { ...search, matches: [], available: 0 } },
};
export const MorningsShown: Story = { args: { showMornings: true } };
/** Expanded outcomes with the horizon tabs and the full report. */
export const WhatHappenedNext: Story = {
  args: {
    showOutcomes: true,
    summary: morningReport(report(1), workouts, false),
  },
  render: function Interactive(args) {
    const [horizon, setHorizon] = useState<Horizon>(1);
    const [analysis, setAnalysis] = useState(false);
    const [mode, setMode] = useState<"By count" | "By intensity" | "By load">(
      "By count",
    );
    return (
      <SearchSummary
        {...args}
        outcomes={
          <>
            <HorizonTabs horizon={horizon} onSelect={setHorizon} />
            <TrainingOutcomesView
              matches={matches}
              nextDay={report(1)}
              report={report(horizon)}
              renderDay={() => null}
              rates="ready"
              onRetry={() => {}}
              sessions={sessions}
              loads={undefined}
              recovery={{
                scores,
                notes,
                summary: recoverySummary(report(horizon), scores),
                loading: false,
                onRetry: () => {},
              }}
              analysis={analysis}
              mode={mode}
              onAnalysis={setAnalysis}
              onMode={setMode}
              onRetrySessions={() => {}}
              onRetryLoads={() => {}}
            />
          </>
        }
      />
    );
  },
};
