import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { colors } from "../colors";
import { reportsEnabled } from "./origin";
import type { Consent } from "./privacy";

export type PrivacyState = {
  value: Consent;
  error?: "read" | "write";
};

type Props = PrivacyState & {
  busy: boolean;
  live?: boolean;
  change: (field: keyof Consent, enabled: boolean) => void;
  retry: () => void;
};

export function ReportPrivacy({
  value,
  error,
  busy,
  change,
  retry,
  live = reportsEnabled,
}: Props) {
  function setting(field: keyof Consent, label: string, description: string) {
    const disabled = busy || !!error || (field === "notes" && !value.reports);
    return (
      <View style={s.setting}>
        <View style={s.row}>
          <Text
            style={[s.label, field === "notes" && !value.reports && s.muted]}
          >
            {label}
          </Text>
          <Switch
            accessibilityLabel={label}
            accessibilityHint={description}
            disabled={disabled}
            value={value[field]}
            trackColor={{
              false: colors.tileEdge,
              true: colors.improved,
            }}
            onValueChange={(enabled) => change(field, enabled)}
          />
        </View>
        <Text style={s.muted}>{description}</Text>
      </View>
    );
  }
  return (
    <View style={s.group}>
      <Text accessibilityRole="header" style={s.title}>
        AI report privacy
      </Text>
      <Text style={s.notice}>
        {live
          ? "Your Mac sends approved data to OpenAI to write the report, then sends the same data and draft to a second OpenAI model for verification. Both steps can incur charges. Reports are saved on this iPhone. You can delete them in Report history."
          : "Preview only. No data leaves this iPhone for AI reports."}
      </Text>
      {setting(
        "reports",
        "AI reports",
        "Allow your Mac to send sleep, heart, training and check-in summaries to OpenAI. Turning this off also disables notes.",
      )}
      {setting(
        "notes",
        "Include notes",
        value.reports
          ? "Share today’s note and selected notes from similar mornings, their workouts and the following mornings with OpenAI."
          : "Turn on AI reports first. Notes need separate permission.",
      )}
      {error && (
        <View style={s.setting}>
          <Text accessibilityRole="alert" style={s.error}>
            {error === "read"
              ? "Couldn’t read your choices. Unlock your iPhone and retry."
              : "Changes weren’t saved. Your previous choices may still be stored. Retry before closing."}
          </Text>
          <Pressable
            disabled={busy}
            accessibilityRole="button"
            onPress={retry}
            style={s.button}
          >
            <Text style={s.action}>
              {error === "read" ? "Retry loading" : "Retry saving"}
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  group: {
    borderTopColor: colors.tileEdge,
    borderBottomColor: colors.tileEdge,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    paddingVertical: 16,
    gap: 12,
  },
  title: { fontSize: 17, fontWeight: "700", color: colors.text },
  notice: { fontSize: 14, lineHeight: 20, color: colors.easier },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 },
  setting: { gap: 4 },
  label: { fontSize: 16, fontWeight: "600", color: colors.text, flex: 1 },
  muted: { fontSize: 14, lineHeight: 20, color: colors.muted },
  error: { fontSize: 15, color: colors.worsened },
  button: { minHeight: 44, justifyContent: "center" },
  action: { color: colors.easier, fontSize: 16, fontWeight: "600" },
});
