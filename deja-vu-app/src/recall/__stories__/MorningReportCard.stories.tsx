import { OpenReportDay } from "../ReportSourceLink";
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import type { MorningCheckInState } from "../../checkin/MorningCheckIn";
import type { Entry } from "../../checkin/morning";
import { MorningReportCard, SearchUnavailable } from "../SimilarMornings";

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

const saved: Entry = {
  status: "saved",
  scores: { energy: 2, soreness: 3, motivation: 4, rested: 2 },
  note: "Heavy legs after yesterday.",
  recordedAt: "2026-06-12T05:42:00.000Z",
  updatedAt: "2026-06-12T05:42:00.000Z",
};

function checkIn(
  entry: Entry | null,
  overrides: Partial<MorningCheckInState> = {},
): MorningCheckInState {
  return {
    day: "2026-06-12",
    history: false,
    entry,
    busy: false,
    error: "",
    retry: () => {},
    edit: () => {},
    skip: async () => {},
    sheet: false,
    ...overrides,
  };
}

const meta = {
  title: "Report/MorningReportCard",
  component: MorningReportCard,
  args: {
    date: +new Date(2026, 5, 12),
    preview,
    failed: false,
    busy: false,
    checkIn: checkIn(saved),
    onSearch: () => {},
  },
} satisfies Meta<typeof MorningReportCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ready: Story = {};

const ride = {
  date: +new Date(2026, 4, 19),
  outsideGroup: false,
  body: [
    "Energy was 2/5 on both mornings.",
    "Cycling · 1 h",
    "Harder than expected · Satisfied",
    "Next morning · Energy 4/5",
  ].join("\n"),
};
const openDay = fn<(date: number) => void>().mockName("Open day in Daily");
const withDayLink: Story["decorators"] = [
  (Story) => (
    <OpenReportDay.Provider value={openDay}>
      <Story />
    </OpenReportDay.Provider>
  ),
];

/** A rated ride is available offline even without enough ratings for a group. */
export const OneExperience: Story = {
  decorators: withDayLink,
  args: {
    preview: {
      headline: "3 similar mornings",
      checkInSummary: "2 check-ins compared · 1 similar",
      closeCheckIns: 1,
      workoutSummary: "You logged 1 workout on 1 of those days.",
      experience: ride,
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole("button", { name: /One experience/i }),
    );
    await expect(openDay).toHaveBeenCalledWith(ride.date);
  },
};

/** The example is separate from the 20 mornings counted above it. */
export const OutsideGroup: Story = {
  decorators: withDayLink,
  args: {
    preview: {
      headline: "20 similar mornings",
      checkInSummary: "No paired check-ins in this group",
      closeCheckIns: 0,
      workoutSummary: "No workouts were found on those days.",
      experience: { ...ride, outsideGroup: true },
    },
  },
};

export const OverlappingRecordings: Story = {
  args: {
    preview: {
      headline: "3 similar mornings",
      checkInSummary: "2 check-ins compared · 0 similar",
      closeCheckIns: 0,
      workoutSummary:
        "3 workouts across 2 days · Includes overlapping recordings",
      recovery: "Your HRV was higher the next morning in 2 of 3 comparisons.",
      averageHrv: "+2 ms",
    },
  },
};

/** HRV fell from a high starting point and still ended above baseline. */
export const RecoveryWithBaseline: Story = {
  args: {
    preview: {
      headline: "5 similar mornings",
      checkInSummary: "3 check-ins compared · 2 similar",
      closeCheckIns: 2,
      workoutSummary: "5 workouts across 5 days",
      recovery: "Your HRV was lower the next morning in 4 of 5 comparisons.",
      averageHrv: "−8 ms",
      nextVsPrior: "+2%",
      baseline: { count: 5, before: 12, after: 2 },
    },
    ai: {
      status: "ready",
      text: [
        "You slept less than usual and reported low energy.",
        "Recovery\nYour HRV was lower the next morning in 4 of 5 comparisons. Across these 5 pairs, next-morning HRV averaged +2% relative to the prior 28-day baseline.",
      ].join("\n\n"),
    },
  },
};

/** Before today's check-in the card asks first and shows nothing else. */
export const AwaitingCheckIn: Story = { args: { checkIn: checkIn(null) } };
export const LoadingCheckIn: Story = {
  args: { checkIn: checkIn(null, { busy: true }) },
};
/** After a skip, the athlete can still check in from the bottom line. */
export const CheckInSkipped: Story = {
  args: { checkIn: checkIn({ status: "skipped" }) },
};
export const CheckInReadError: Story = {
  args: {
    checkIn: checkIn(null, {
      error: "Can’t read your check-in. Unlock your phone and retry.",
    }),
  },
};
export const Saved: Story = {
  args: {
    date: +new Date(2026, 5, 11),
    ai: {
      status: "changed",
      restoredAt: +new Date(2026, 5, 12, 8, 35),
      text: "You slept 6 h 5 min. Your energy was low despite strong motivation.\n\nOn a similar morning, you went for an easy ride and felt more rested the next day.",
      regenerate: () => {},
    },
  },
};
/** The first report of the day: today is written from the check-in while the past is read. */
export const Writing: Story = { args: { ai: { status: "loading" } } };
/** The same wait before mornings have been compared. */
export const WritingWhileComparing: Story = {
  args: { preview: undefined, busy: true, ai: { status: "loading" } },
};
/** A report saved earlier today appears at once, while mornings are still being compared. */
export const SavedWhileComparing: Story = {
  args: {
    preview: undefined,
    busy: true,
    ai: {
      status: "changed",
      restoredAt: +new Date(2026, 5, 12, 8, 35),
      text: "You slept 6 h 5 min. Your energy was low despite strong motivation.\n\nOn a similar morning, you went for an easy ride and felt more rested the next day.",
    },
  },
};
/** The AI sections read as one timeline, like an earlier day. */
export const Sections: Story = {
  args: {
    date: +new Date(2026, 5, 9),
    ai: {
      status: "ready",
      text: [
        "You slept less than usual and feel low on energy, but your motivation is high after a heavier week.",
        "Training\nOn days with two workouts, 5 of 7 rated sessions felt harder than expected. You were satisfied with 4 of those 5.",
        "Recovery\nAfter days with two workouts, your HRV fell on 4 of 6 paired mornings and rose on 2 of 6.",
        "Something familiar\nTue, 19 May 2026 · One experience\nYou noted heavy legs before a tempo run and rated it harder than expected. The next morning you felt more rested.",
      ].join("\n\n"),
      regenerate: () => {},
    },
  },
};
const paired = [
  "2026-04-04",
  "2026-04-11",
  "2026-05-01",
  "2026-05-08",
  "2026-05-19",
];
export const FollowUps: Story = {
  decorators: [
    (Story) => (
      <OpenReportDay.Provider value={() => {}}>
        <Story />
      </OpenReportDay.Provider>
    ),
  ],
  args: {
    ai: {
      status: "ready",
      text: [
        "You felt low on energy after a shorter night.",
        "Training\nYou rated 3 of 4 workouts harder than expected.",
        "Recovery\n3 days later · HRV was higher on 4 of 5 single-workout days.\n7 days later · HRV was lower on 3 of 4 single-workout days.",
        "Something familiar\nTue, 19 May 2026 · One experience\nYou mentioned tired legs before a short ride.",
      ].join("\n\n"),
      sources: {
        Training: [
          {
            metric: "training",
            days: ["2026-04-02", "2026-04-02", paired[1], paired[2]],
          },
        ],
        Recovery: [
          { metric: "hrv", horizon: 3, days: paired },
          { metric: "hrv", horizon: 7, days: paired.slice(1) },
        ],
      },
    },
  },
};
export const MixedRecovery: Story = {
  args: {
    ai: {
      status: "ready",
      text: "You slept less than usual.\n\nRecovery\nYou felt more rested after 3 of 5 similar mornings.\n7 days later · Energy was lower on 2 of 4 multiple-workout days.",
    },
  },
};
/** The subtle chevron folds the report into one line. */
export const Collapsed: Story = {
  args: { date: +new Date(2026, 5, 10) },
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole("button", { name: "Collapse report" }),
    );
  },
};
export const Searching: Story = { args: { preview: undefined, busy: true } };
export const SearchFailed: Story = {
  args: { preview: undefined, failed: true },
};
export const TwoWorkoutsOnOneDay: Story = {
  args: {
    preview: {
      headline: "3 similar mornings",
      workoutSummary: "You logged 2 workouts on 1 of those days.",
    },
  },
};
export const NoMatches: Story = {
  args: { preview: { headline: "No close matches among 6 earlier mornings." } },
};
export const NoComparableMornings: Story = {
  args: { preview: { headline: "No comparable mornings yet." } },
};
/** Sleep is still in progress, so the card keeps only the check-in. */
export const Unavailable: Story = {
  args: {
    preview: undefined,
    unavailable: (
      <SearchUnavailable
        day={{ partial: true, refreshedAt: new Date(2026, 5, 12, 8) }}
        today
      />
    ),
  },
};

/** A failed update keeps the earlier narrative and the independent local counts. */
export const OfflineWithSavedMemory: Story = {
  args: {
    ai: {
      status: "offline",
      restoredAt: +new Date(2026, 5, 12, 8, 35),
      text: "You described heavy legs this morning.\n\nOn one earlier morning you also noted heavy legs. You rated that day’s ride harder than expected and were satisfied with it.",
      regenerate: () => {},
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole("button", { name: "View local summary" }),
    );
    await canvas.findByRole("button", { name: "Hide local summary" });
    await canvas.findByText(/On one earlier morning/);
  },
};
