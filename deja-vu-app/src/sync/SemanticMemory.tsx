import { fetch } from "expo/fetch";
import { uuid } from "expo-modules-core";
import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { morningRevision, readMorning } from "../checkin/store";
import { historyStore } from "../history/device";
import { tokenKey } from "../pairing/origin";
import { vault } from "../pairing/vault";
import { Skeleton } from "../Skeleton";
import { countNotes, importNotes } from "./import";
import { memoryChoice } from "./permission";
import { MemoryPanel, type Action, type MemoryState } from "./MemoryPanel";

const live = process.env.EXPO_PUBLIC_PRIVATE_MEMORY_ENABLED === "true";

export function SemanticMemory({
  origin,
  disabled,
  setWorking,
}: {
  origin: string;
  disabled: boolean;
  setWorking: (value: boolean) => void;
}) {
  const [state, setState] = useState<MemoryState>();
  const reviewed = useRef<number | undefined>(undefined);
  const active = useRef<AbortController | null>(null);
  async function load(extra: Partial<MemoryState> = {}) {
    try {
      const current = await memoryChoice(vault);
      if (current && current.owner !== tokenKey(origin))
        throw Error("Different pairing");
      setState({ mode: current?.mode ?? "off", ...extra });
    } catch {
      setState({ mode: "unavailable" });
    }
  }
  useEffect(() => {
    void load();
    const listener = AppState.addEventListener("change", (next) => {
      if (next !== "active") active.current?.abort();
    });
    return () => {
      listener.remove();
      active.current?.abort();
    };
  }, [origin]);

  async function run(action: Action) {
    if (action === "cancel") {
      if (active.current) active.current.abort();
      else await load();
      return;
    }
    if (active.current || disabled) return;
    if (action === "load") return load();
    const controller = new AbortController();
    active.current = controller;
    setWorking(true);
    setState({ mode: state?.mode ?? "off", task: action });
    try {
      if (action === "count") {
        reviewed.current = morningRevision();
        await load({ count: await countNotes(readMorning, controller.signal) });
      } else {
        if (
          action === "approve" &&
          (!state?.count || reviewed.current !== morningRevision())
        )
          throw Error("Count again");
        const confirmed = await importNotes(
          {
            address: origin,
            vault,
            send: fetch,
            uuid: uuid.v4,
            live,
            signal: controller.signal,
            queue: async () => (await historyStore()).sync,
            progress: (confirmed) =>
              setState((old) => old && { ...old, confirmed }),
          },
          action,
        );
        await load({ confirmed });
      }
    } catch {
      await load({ error: !controller.signal.aborted });
    } finally {
      active.current = null;
      setWorking(false);
    }
  }
  if (!state)
    return (
      <Skeleton
        loading
        label="Reading semantic memory settings"
        variant="cards"
      >
        {null}
      </Skeleton>
    );
  return (
    <MemoryPanel state={state} live={live} disabled={disabled} run={run} />
  );
}
