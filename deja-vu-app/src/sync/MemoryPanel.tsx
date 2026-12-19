import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "../colors";

export type MemoryState = {
  mode: "off" | "on" | "removing" | "unavailable";
  count?: number;
  empty?: number;
  late?: number;
  skipped?: number;
  invalid?: number;
  includedEdits?: string[];
  excludedLate?: string[];
  confirmed?: number;
  error?: boolean;
  task?: "count" | "approve" | "resume" | "withdraw";
};
export type Action = NonNullable<MemoryState["task"]> | "cancel" | "load";

export function MemoryPanel({
  state,
  live,
  disabled,
  run,
}: {
  state: MemoryState;
  live: boolean;
  disabled: boolean;
  run: (action: Action) => void;
}) {
  const { mode, count, confirmed, task, error } = state;
  function button(text: string, action: Action) {
    return (
      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        onPress={() => run(action)}
        style={s.button}
      >
        <Text style={[s.action, disabled && s.muted]}>{text}</Text>
      </Pressable>
    );
  }
  return (
    <View style={s.group}>
      <Text accessibilityRole="header" style={s.title}>
        Semantic memory
      </Text>
      {mode === "unavailable" ? (
        <>
          <Text style={s.error}>
            Couldn’t read this Mac’s memory settings. Unlock your iPhone and
            check the original pairing.
          </Text>
          {button("Retry loading", "load")}
        </>
      ) : (
        <>
          {!live && (
            <Text style={s.notice}>
              Preview only. Counting stays on this iPhone. Transfers are
              disabled.
            </Text>
          )}
          {error && (
            <Text accessibilityRole="alert" style={s.error}>
              {mode === "removing"
                ? "Removal is pending. Reconnect to the paired Mac and retry."
                : "Couldn’t finish. Check your connection, pairing and Mac settings, then retry."}
            </Text>
          )}
          {task ? (
            <>
              <Text accessibilityLiveRegion="polite" style={s.body}>
                {task === "count"
                  ? "Counting eligible notes…"
                  : mode === "removing" || task === "withdraw"
                    ? "Removing vectors…"
                    : `Importing notes… ${confirmed ?? 0} confirmed`}
              </Text>
              {button("Stop", "cancel")}
            </>
          ) : mode === "removing" ? (
            <>
              <Text style={s.body}>
                Off · Vector removal pending. Keep this Mac paired until removal
                finishes.
              </Text>
              {live && button("Retry removal", "resume")}
            </>
          ) : mode === "on" ? (
            <>
              <Text accessibilityLiveRegion="polite" style={s.body}>
                On ·{" "}
                {confirmed === undefined
                  ? "Manual import"
                  : confirmed === 0
                    ? "Up to date"
                    : `${confirmed} imported this time`}
              </Text>
              <Text style={s.muted}>
                Run import again to include changes. Turn this off before
                forgetting your Mac so it can remove cloud vectors. Your notes
                stay on this iPhone.
              </Text>
              {live &&
                button(error ? "Retry import" : "Import changes", "resume")}
              {button("Turn off and remove vectors", "withdraw")}
            </>
          ) : count === undefined ? (
            <>
              <Text style={s.muted}>
                Off · Count morning notes first saved by noon. No notes are sent
                while counting.
              </Text>
              {button("Count eligible notes", "count")}
            </>
          ) : (
            <>
              <Text accessibilityLiveRegion="polite" style={s.body}>
                {count} eligible {count === 1 ? "note" : "notes"}
              </Text>
              <Text style={s.muted}>
                Excluded · No text {state.empty ?? 0} · Saved or edited after
                noon {state.late ?? 0} · Skipped {state.skipped ?? 0}
                {state.invalid ? ` · Other time issues ${state.invalid}` : ""}
              </Text>
              {!!state.includedEdits?.length && (
                <Text style={s.body}>
                  Included for this historical import · Edited after noon on{" "}
                  {state.includedEdits.join(", ")}
                </Text>
              )}
              {!!state.excludedLate?.length && (
                <Text style={s.muted}>
                  Excluded after noon · {state.excludedLate.join(", ")}
                </Text>
              )}
              {count > 0 && live && (
                <>
                  <Text style={s.muted}>
                    Allow your paired Mac to send all eligible morning notes,
                    future changes and search text to OpenAI. OpenAI may also
                    compare your current note with up to five earlier notes.
                    Notes can identify you. API charges apply.
                  </Text>
                  <Text style={s.muted}>
                    Qdrant Cloud keeps sensitive vectors and technical IDs until
                    removal. Turning this off queues deletion. OpenAI abuse logs
                    may last 30 days or longer by exception. Provider logs and
                    backups may outlast deletion.
                  </Text>
                  <Text style={s.muted}>
                    Originals stay here. Using notes in reports requires
                    separate report permissions.
                  </Text>
                  {button("Allow and import", "approve")}
                </>
              )}
              {button("Back", "cancel")}
            </>
          )}
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  group: {
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.tileEdge,
  },
  title: { fontSize: 17, fontWeight: "700", color: colors.text },
  body: { fontSize: 16, color: colors.text },
  muted: { fontSize: 14, lineHeight: 20, color: colors.muted },
  notice: { fontSize: 14, lineHeight: 20, color: colors.easier },
  error: { fontSize: 15, color: colors.worsened },
  button: { minHeight: 44, justifyContent: "center", paddingHorizontal: 6 },
  action: { color: colors.easier, fontSize: 16, fontWeight: "600" },
});
