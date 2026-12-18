import { fetch } from "expo/fetch";
import * as SecureStore from "expo-secure-store";
import { useEffect, useRef, useState } from "react";
import { Pressable, Text } from "react-native";
import { colors } from "../colors";
import { type Action, type State, connect, privateOrigin } from "./client";
import { PairingPanel } from "./PairingPanel";

const vault = {
  read: SecureStore.getItemAsync,
  save: (key: string, token: string) =>
    SecureStore.setItemAsync(key, token, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    }),
  remove: SecureStore.deleteItemAsync,
};
export function MacConnection({ address }: { address: string }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<State>("empty");
  const [paired, setPaired] = useState(false);
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const origin = privateOrigin(address);
  if (!origin)
    return (
      <Text style={{ color: colors.muted }}>
        Set a valid HTTPS address for the private Mac connection.
      </Text>
    );
  async function run(action: Action, code?: string) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    const result = await connect(
      address,
      vault,
      fetch,
      action,
      controller.signal,
      code,
    );
    if (controller.signal.aborted) return;
    active.current = null;
    if (result !== "offline" && result !== "storage")
      setPaired(result === "saved" || result === "verified");
    setState(result);
    setBusy(false);
  }
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        disabled={busy}
        style={{ paddingVertical: 14 }}
        onPress={() => {
          if (!open) void run("load");
          setOpen(!open);
        }}
      >
        <Text style={{ color: colors.easier, fontSize: 16, fontWeight: "600" }}>
          {open ? "Hide Mac connection" : "Mac connection"}
        </Text>
      </Pressable>
      {open && <PairingPanel {...{ origin, state, paired, busy, run }} />}
    </>
  );
}
