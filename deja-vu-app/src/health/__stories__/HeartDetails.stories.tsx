import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { useState } from "react";
import { standard, swimFallback } from "../intensity";
import { HeartDetails } from "../WorkoutHeart";
import type { Boundaries, Interval } from "../zones";

// Fictional one-hour ride: minutes spent at each heart rate.
const minutes = (rate: number, count: number): Interval => ({
  rate,
  milliseconds: count * 60_000,
});
const ride = [
  minutes(120, 12),
  minutes(138, 20),
  minutes(152, 18),
  minutes(166, 7),
  minutes(178, 3),
];
const zones: Boundaries = [130, 145, 160, 172];
const series = {
  intervals: ride,
  average: 146,
  maximum: 183,
  policy: standard,
};

// The sheet opens as a page sheet on iPhone. Stories render it inline.
const meta = {
  title: "Workouts/HeartDetails",
  component: HeartDetails,
  args: {
    session: {
      activity: "Cycling",
      start: +new Date(2026, 5, 11, 17, 30),
      seconds: 3600,
      averageHR: 146,
      maximumHR: 183,
    },
    series,
    failed: false,
    zones,
    storeError: false,
    draft: null,
    busy: false,
    saveError: false,
    onClose: () => {},
    onRetry: () => {},
    onDraft: () => {},
    onSave: () => {},
    onCancel: () => {},
  },
} satisfies Meta<typeof HeartDetails>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ride: Story = {};
export const Loading: Story = { args: { series: null, zones: undefined } };
/** Average and maximum come from linked samples when HealthKit has no statistics. */
export const StatisticsFromSamples: Story = {
  args: {
    session: { ...meta.args.session, averageHR: null, maximumHR: null },
  },
};
export const EstimatedSwim: Story = {
  args: {
    session: {
      ...meta.args.session,
      activity: "Swimming",
      seconds: 3000,
      averageHR: 138,
      maximumHR: 157,
    },
    series: {
      intervals: [minutes(125, 15), minutes(140, 12), minutes(150, 6)],
      average: 138,
      maximum: 157,
      policy: swimFallback,
    },
  },
};
export const NoLinkedSamples: Story = {
  args: { series: { ...series, intervals: [], average: null, maximum: null } },
};
/** Twenty covered minutes of an hour hide the zone breakdown. */
export const LowCoverage: Story = {
  args: {
    series: { ...series, intervals: [minutes(138, 12), minutes(152, 8)] },
  },
};
export const NoZonesSet: Story = { args: { zones: null } };
export const SamplesFailed: Story = { args: { failed: true, series: null } };
export const ZoneSettingsFailed: Story = {
  args: { storeError: true, zones: undefined },
};
export const EditingZones: Story = {
  render: function Interactive(args) {
    const [draft, setDraft] = useState<string[] | null>(zones.map(String));
    return (
      <HeartDetails
        {...args}
        draft={draft}
        onDraft={setDraft}
        onCancel={() => setDraft(null)}
      />
    );
  },
};
export const FirstZones: Story = {
  args: { zones: null, draft: ["", "", "", ""] },
};
export const InvalidZones: Story = {
  args: { draft: ["130", "125", "160", "172"] },
};
export const SavingZones: Story = {
  args: { draft: zones.map(String), busy: true },
};
export const SaveFailed: Story = {
  args: { draft: zones.map(String), saveError: true },
};
