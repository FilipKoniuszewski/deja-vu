import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { useState } from "react";
import { View } from "react-native";
import { colors } from "../../colors";
import { changeConsent, off } from "../privacy";
import { PairingPanel } from "../PairingPanel";
import { ReportPrivacy } from "../ReportPrivacy";

const meta = {
  title: "Settings/AI report privacy",
  component: ReportPrivacy,
  args: { value: off, busy: false, change: () => {}, retry: () => {} },
  decorators: [
    (Story) => (
      <View
        style={{ backgroundColor: colors.panel, padding: 16, maxWidth: 360 }}
      >
        <Story />
      </View>
    ),
  ],
} satisfies Meta<typeof ReportPrivacy>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Off: Story = {
  render: function Interactive(args) {
    const [value, setValue] = useState(off);
    return (
      <ReportPrivacy
        {...args}
        value={value}
        change={(field, enabled) =>
          setValue(changeConsent(value, field, enabled))
        }
      />
    );
  },
};
export const Summaries: Story = {
  args: { value: { reports: true, notes: false } },
};
export const WithNotes: Story = {
  args: { value: { reports: true, notes: true } },
};
export const Saving: Story = { args: { busy: true } };
export const ReadError: Story = { args: { error: "read" } };
export const WriteError: Story = { args: { error: "write" } };

export const Paired: Story = {
  render: (args) => (
    <PairingPanel
      origin="https://training-mac.local:3443"
      state="saved"
      paired
      busy={false}
      run={() => {}}
      privacy={<ReportPrivacy {...args} />}
    />
  ),
};

export const VerifiedReports: Story = { args: { live: true } };
