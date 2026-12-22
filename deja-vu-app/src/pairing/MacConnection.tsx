import { memoryChoice } from "../sync/permission";
import { macAddress, memoryEnabled, tokenKey } from "./origin";
import { fetch } from "expo/fetch";
import { vault } from "./vault";
import { useEffect, useRef, useState } from "react";
import { Text } from "react-native";
import { Skeleton } from "../Skeleton";
import { colors } from "../colors";
import { type Action, type State, connect, privateOrigin } from "./client";
import { PairingPanel } from "./PairingPanel";
import { ReportPrivacy, type PrivacyState } from "./ReportPrivacy";
import {
  aiConsent,
  off,
  readConsent,
  saveConsent,
  type Consent,
} from "./privacy";

export function MacConnection({ address }: { address: string }) {
  const [state, setState] = useState<State>();

  const [paired, setPaired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [privacy, setPrivacy] = useState<PrivacyState>({ value: off });
  const pending = useRef<Consent | null>(null);
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    void run("load");
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [address]);
  const origin = privateOrigin(address);
  if (!origin)
    return (
      <Text style={{ color: colors.muted }}>
        Set a valid HTTPS address for the private Mac connection.
      </Text>
    );
  async function preferences(next?: Consent) {
    try {
      if (next)
        await saveConsent(
          address,
          vault,
          next,
          memoryEnabled ? macAddress : undefined,
        );
      const value = next ?? (await readConsent(address, vault));
      pending.current = null;
      const memory = await memoryChoice(vault);
      setPrivacy({
        value,
        imported:
          memory?.owner === tokenKey(privateOrigin(address)!) &&
          memory?.mode === "on" &&
          !value.notes,
      });
    } catch {
      pending.current = next ?? null;
      setPrivacy({ value: off, error: next ? "write" : "read" });
    }
  }
  async function update(next?: Consent) {
    if (active.current) return;
    active.current = new AbortController();
    setBusy(true);
    await preferences(next);
    active.current = null;
    setBusy(false);
  }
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
    if (
      result === "empty" ||
      result === "revoked" ||
      (action === "pair" && result === "saved")
    ) {
      pending.current = null;
      setPrivacy({ value: off });
    }
    if (result === "saved" && action === "load" && !pending.current)
      await preferences();
    if (controller.signal.aborted) return;
    active.current = null;
    if (result !== "offline" && result !== "storage")
      setPaired(result === "saved" || result === "verified");
    setState(result);
    setBusy(false);
  }
  if (!state)
    return (
      <Skeleton loading label="Reading saved pairing" variant="cards">
        {null}
      </Skeleton>
    );
  return (
    <PairingPanel
      {...{ origin, state, paired, busy, run }}
      privacy={
        <ReportPrivacy
          {...privacy}
          busy={busy}
          change={(enabled) => void update(aiConsent(enabled))}
          retry={() => void update(pending.current ?? undefined)}
        />
      }
    />
  );
}
