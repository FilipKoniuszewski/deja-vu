import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { screen, userEvent } from "storybook/test";
import App from "../../App";
import { resetStore } from "./fictionalHealth";

// The whole app on a fictional athlete. HealthKit and the Keychain are
// replaced in .storybook/preview.tsx, so every read, match and report uses
// the app's own code. Check-ins and zone edits stay in memory until the
// story reloads.
const meta = {
  title: "Pages/App",
  component: App,
  tags: ["!autodocs"],
  parameters: {
    page: true,
    // Full pages change with every component. Component stories carry the
    // visual checks.
    chromatic: { disableSnapshot: true },
  },
} satisfies Meta<typeof App>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Opens on today's morning report, as after an earlier read. */
export const Today: Story = { beforeEach: () => resetStore() };
/** After skipping today's check-in, the morning report replaces the prompt. */
export const TodayAfterSkip: Story = {
  beforeEach: () => resetStore(),
  play: async () => {
    await userEvent.click(
      await screen.findByRole(
        "button",
        { name: "Skip and show the report" },
        { timeout: 15000 },
      ),
    );
  },
};
/** An earlier day reads as a story: morning, training and the next morning. */
export const PastDay: Story = {
  beforeEach: () => resetStore(),
  play: async () => {
    await userEvent.click(
      await screen.findByRole(
        "button",
        { name: /^Tuesday, 9 June/ },
        { timeout: 15000 },
      ),
    );
  },
};
/** First launch before the athlete reads Apple Health. */
export const FirstLaunch: Story = {
  beforeEach: () => resetStore({ startup: false }),
};
/** No saved check-ins, so reports rely on heart data and workouts. */
export const WithoutCheckIns: Story = {
  beforeEach: () => resetStore({ checkIns: false }),
};
/** Opens today's similar mornings and what happened next. */
export const SimilarMornings: Story = {
  beforeEach: () => resetStore(),
  play: async () => {
    await userEvent.click(
      await screen.findByRole(
        "button",
        { name: "Skip and show the report" },
        { timeout: 15000 },
      ),
    );
    await userEvent.click(
      await screen.findByRole(
        "button",
        { name: "Explore similar mornings" },
        { timeout: 15000 },
      ),
    );
    await userEvent.click(
      await screen.findByRole(
        "button",
        { name: "The next morning" },
        { timeout: 15000 },
      ),
    );
  },
};
/** Heart history across ranges, read lazily when the tab opens. */
export const Trends: Story = {
  beforeEach: () => resetStore(),
  play: async () => {
    await userEvent.click(
      await screen.findByRole("tab", { name: "Trends" }, { timeout: 15000 }),
    );
  },
};

/** Settings pushes over Daily, a section pushes over Settings and both go back. */
export const SettingsNavigation: Story = {
  beforeEach: () => resetStore(),
  play: async () => {
    await userEvent.click(
      await screen.findByRole("button", { name: "Settings" }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Data sources" }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Back to settings" }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Back to Daily" }),
    );
    await screen.findByRole("button", { name: "Settings" });
  },
};

/** Chart selection belongs to Trends. Daily keeps the original morning. */
export const ReturnFromTrends: Story = {
  beforeEach: () => resetStore(),
  play: async () => {
    await userEvent.click(
      await screen.findByRole("tab", { name: "Trends" }, { timeout: 15000 }),
    );
    const chart = await screen.findByLabelText("HRV trend");
    const { left, top } = chart.getBoundingClientRect();
    await userEvent.pointer({
      target: chart,
      coords: { clientX: left + 10, clientY: top + 20 },
      keys: "[MouseLeft]",
    });
    await screen.findByText("6 Jun 2026");
    await userEvent.click(screen.getByRole("tab", { name: "Daily" }));
    await screen.findByRole("button", { name: "Skip and show the report" });
    await userEvent.click(screen.getByRole("tab", { name: "Trends" }));
    await screen.findByText("12 Jun 2026");
  },
};
