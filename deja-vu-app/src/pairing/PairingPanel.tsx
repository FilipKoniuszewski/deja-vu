import { type ReactNode, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { colors } from "../colors";
import { isRailway } from "./origin";
import type { Action, State } from "./client";

const messages: Record<State, string> = {
  empty: "Enter the single-use code shown on your Mac.",
  saved: "Pairing saved on this iPhone.",
  verified: "Your Mac accepted this iPhone.",
  invalid: "Enter all 20 characters of the code.",
  rejected: "Code invalid or expired. Get a new code on your Mac.",
  revoked: "Your Mac no longer accepts this pairing. Get a new code.",
  offline: "Connection failed. Check the Mac address, network and certificate.",
  storage: "Couldn’t access Keychain. Unlock your iPhone and retry.",
  unsaved:
    "Couldn’t save the pairing. Revoke it on your Mac and get a new code.",
};
export function PairingPanel({
  origin,
  state,
  paired,
  busy,
  run,
  privacy,
}: {
  origin: string;
  state: State;
  paired: boolean;
  busy: boolean;
  privacy?: ReactNode;
  run: (action: Action, code?: string) => void;
}) {
  const railway = isRailway(origin);
  const status = railway
    ? {
        ...messages,
        verified: "Railway accepted this iPhone.",
        revoked: "This pairing was revoked. Get a new code.",
        offline: "Connection failed. Check your network and try again.",
        unsaved:
          "Couldn’t save the pairing. Revoke it on the server and try again.",
      }
    : messages;
  const [code, setCode] = useState("");
  function button(title: string, action: Action) {
    return (
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        style={s.button}
        onPress={() => {
          run(action, code.trim().toLowerCase());
          setCode("");
        }}
      >
        <Text style={s.action}>{title}</Text>
      </Pressable>
    );
  }
  return (
    <View style={s.panel}>
      <Text style={s.heading}>{origin}</Text>
      <Text style={s.note}>Pairing shares no health data or notes.</Text>
      <Text accessibilityLiveRegion="polite" style={s.body}>
        {busy ? "Working…" : status[state]}
      </Text>
      {state === "storage" ? (
        button("Retry", "load")
      ) : paired ? (
        <>
          {button("Check connection", "check")}
          {privacy}
          <Text style={s.note}>
            Forgetting removes the token here. Revoke access on{" "}
            {railway ? "Railway" : "your Mac"} separately.
          </Text>
          {button("Forget on this iPhone", "forget")}
        </>
      ) : (
        <>
          <TextInput
            accessibilityLabel="Single-use pairing code"
            placeholder="Pairing code"
            placeholderTextColor={colors.muted}
            style={s.input}
            value={code}
            editable={!busy}
            secureTextEntry
            autoCorrect={false}
            autoCapitalize="none"
            onChangeText={setCode}
          />
          {button("Pair iPhone", "pair")}
        </>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  panel: {
    backgroundColor: colors.panel,
    padding: 16,
    borderRadius: 16,
    gap: 12,
  },
  heading: { color: colors.text, fontSize: 17, fontWeight: "600" },
  body: { color: colors.text, fontSize: 16 },
  note: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  input: {
    backgroundColor: colors.background,
    color: colors.text,
    padding: 12,
    borderRadius: 10,
    fontSize: 16,
    minHeight: 44,
  },
  button: {
    backgroundColor: colors.secondaryAction,
    padding: 12,
    minHeight: 44,
    borderRadius: 10,
  },
  action: {
    color: colors.text,
    textAlign: "center",
    fontWeight: "600",
    fontSize: 16,
  },
});
