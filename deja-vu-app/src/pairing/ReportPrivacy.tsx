import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { colors } from "../colors";
import { reportsEnabled, isRailway, privateAddress } from "./origin";
import type { Consent } from "./privacy";

export type PrivacyState = {
  value: Consent;
  imported?: boolean;
  error?: "read" | "write";
};

type Props = PrivacyState & {
  busy: boolean;
  live?: boolean;
  change: (enabled: boolean) => void;
  retry: () => void;
};

export function ReportPrivacy({
  value,
  imported,
  error,
  busy,
  change,
  retry,
  live = reportsEnabled,
}: Props) {
  return (
    <View style={s.group}>
      <Text accessibilityRole="header" style={s.title}>
        AI privacy
      </Text>
      <View style={s.row}>
        <Text style={s.label}>Share data with AI</Text>
        <Switch
          accessibilityLabel="Share data with AI"
          disabled={busy || !!error || !live}
          value={value.reports && value.notes}
          onValueChange={change}
          trackColor={{ false: colors.tileEdge, true: colors.improved }}
        />
      </View>
      {!live && (
        <Text style={s.notice}>AI sharing is unavailable in this build.</Text>
      )}
      <Text style={s.muted}>
        {privateAddress && isRailway(privateAddress)
          ? "Railway processes and forwards"
          : "Your paired Mac sends"}{" "}
        sleep, heart, training and check-in summaries, selected notes and report
        drafts to OpenAI for reports and verification. It also sends past and
        new morning notes for search. API charges apply.
      </Text>
      {privateAddress && isRailway(privateAddress) && live && (
        <Text style={s.muted}>
          Turning this on moves note sync for this app to Railway. Existing
          indexed notes keep their IDs.
        </Text>
      )}
      <Text style={s.muted}>
        Qdrant Cloud stores note vectors and technical IDs. Turning this off
        stops sharing and queues vector removal. Originals stay here. OpenAI
        logs may last 30 days or longer by exception. Backups may outlast
        deletion.
      </Text>
      {imported && (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => change(false)}
          style={s.button}
        >
          <Text style={s.action}>Remove previously imported data</Text>
        </Pressable>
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
