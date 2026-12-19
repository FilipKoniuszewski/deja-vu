import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { useState } from "react";
import { baselineDays } from "../baseline";
import { shiftDay } from "../dayNavigation";
import { trendPoints, type Span, type TrendDay } from "../trends";
import { TrendsView } from "../WeeklyTrends";

// Fictional year of mornings ending on the story clock's date.
const today = +new Date(2026, 5, 12);
const total = 365 + baselineDays;
const history: TrendDay[] = Array.from({ length: total }, (_, i) => ({
  date: shiftDay(today, i - total + 1),
  hrv:
    i % 17 === 5
      ? null
      : Math.round(60 + 5 * Math.sin(i / 45) + ((i * 7) % 9) - 4),
  resting: Math.round(50 - 2 * Math.sin(i / 45) + ((i * 3) % 5) / 2),
  count: 3,
  partial: i % 23 === 4,
}));
// Watch VO₂ max estimates arrive every few days, with a gap in spring.
const fitness = new Map(
  history
    .filter((_, i) => i % 6 === 0 && (i < 300 || i > 360))
    .map((d, i) => [d.date, 44 + Math.sin(i / 6) + i / 40] as const),
);

type Options = {
  span?: Span;
  history?: "loading" | "failed" | "ready";
  fitness?: "loading" | "failed" | "ready";
  days?: TrendDay[];
  estimates?: Map<number, number>;
};

/** Mirrors the container: points for the range plus its baseline window. */
function Trends({
  span: initial = 7,
  history: read = "ready",
  fitness: vo2 = "ready",
  days = history,
  estimates = fitness,
}: Options) {
  const [span, setSpan] = useState<Span>(initial);
  const [selected, setSelected] = useState(today);
  const points = trendPoints(
    days.slice(-(span + baselineDays)),
    span === 365,
    baselineDays,
    vo2 === "ready" ? estimates : undefined,
  );
  const idx = points.findIndex(
    (d) => d.start <= selected && selected <= d.date,
  );
  return (
    <TrendsView
      points={points}
      current={idx < 0 ? points.length - 1 : idx}
      width={390}
      onSelect={setSelected}
      span={span}
      onSpan={(n) => {
        if (selected < shiftDay(today, 1 - n)) setSelected(today);
        setSpan(n);
      }}
      history={read}
      onRetry={() => {}}
      fitness={vo2}
      onRetryFitness={() => {}}
    />
  );
}

const meta = {
  title: "Trends/TrendsView",
  component: Trends,
  args: { span: 7, history: "ready", fitness: "ready" },
  argTypes: {
    span: { control: "inline-radio", options: [7, 30, 90, 365] },
    history: {
      control: "inline-radio",
      options: ["loading", "failed", "ready"],
    },
    fitness: {
      control: "inline-radio",
      options: ["loading", "failed", "ready"],
    },
  },
} satisfies Meta<typeof Trends>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SevenDays: Story = {};
export const ThirtyDays: Story = { args: { span: 30 } };
export const NinetyDays: Story = { args: { span: 90 } };
/** Weekly averages with the number of days that had readings. */
export const OneYear: Story = { args: { span: 365 } };
export const LoadingHistory: Story = { args: { history: "loading" } };
export const HistoryFailed: Story = { args: { history: "failed" } };
export const LoadingVo2Max: Story = { args: { fitness: "loading" } };
export const Vo2MaxFailed: Story = { args: { fitness: "failed" } };
/** No estimate this week, so the last earlier one is shown with its date. */
export const LastVo2MaxEstimate: Story = {
  args: {
    estimates: new Map(
      [...fitness].filter(([date]) => date < shiftDay(today, -20)),
    ),
  },
};
/** Days without HRV or resting HR stay empty rather than estimated. */
export const MissingReadings: Story = {
  args: {
    span: 30,
    days: history.map((d, i) =>
      i > total - 18 && i < total - 6 ? { ...d, hrv: null, resting: null } : d,
    ),
  },
};
