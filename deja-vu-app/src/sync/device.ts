import { fetch } from "expo/fetch";
import { uuid } from "expo-modules-core";
import { AppState, Platform } from "react-native";
import { subscribeMorning } from "../checkin/store";
import { historyStore } from "../history/device";
import { accessBlocked, subscribeAccess } from "../pairing/access";
import { reportsEnabled, privateOrigin, tokenKey } from "../pairing/origin";
import { readConsent } from "../pairing/privacy";
import { vault } from "../pairing/vault";
import { importNotes } from "./import";
import { memoryChoice } from "./permission";

const live = process.env.EXPO_PUBLIC_PRIVATE_MEMORY_ENABLED === "true";

function transfer(
  address: string,
  action: "approve" | "resume" | "withdraw",
  signal: AbortSignal,
) {
  return importNotes(
    {
      address,
      live,
      vault,
      send: fetch,
      uuid: uuid.v4,
      signal,
      queue: async () => (await historyStore()).sync,
    },
    action,
  );
}

// Let a new morning reach the index before searching by its point ID.
let currentSync = Promise.resolve();
export function pendingSync() {
  return currentSync;
}

export function watchNotes(address?: string) {
  const origin = address && privateOrigin(address);
  if (!origin || !live || Platform.OS !== "ios") return;
  let active: AbortController | undefined;
  let tail = Promise.resolve();
  function refresh() {
    active?.abort();
    if (AppState.currentState !== "active" || accessBlocked() || !origin)
      return;
    const controller = new AbortController();
    active = controller;
    currentSync = tail = tail
      .then(async () => {
        if (controller.signal.aborted) return;
        const choice = await memoryChoice(vault);
        if (choice && choice.owner !== tokenKey(origin)) return;
        if (choice?.mode === "removing") {
          await transfer(origin, "resume", controller.signal);
        }
        if (
          !controller.signal.aborted &&
          reportsEnabled &&
          (await readConsent(origin, vault)).notes
        ) {
          await transfer(
            origin,
            choice?.mode === "on" ? "resume" : "approve",
            controller.signal,
          );
        }
      })
      .catch(() => {
        /* Pending changes resume on the next foreground or edit. */
      });
  }
  const access = subscribeAccess(refresh);
  const morning = subscribeMorning(refresh);
  const state = AppState.addEventListener("change", refresh);
  refresh();
  return () => {
    active?.abort();
    access();
    morning();
    state.remove();
  };
}
