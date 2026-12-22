import {
  memoryChoice,
  saveMemoryChoice,
  revokeMemory,
} from "../sync/permission";
import { changeAccess } from "./access";
import type { Vault } from "./client";
import { isRailway, privateOrigin, tokenKey, preferenceKey } from "./origin";

export type Consent = Readonly<{ reports: boolean; notes: boolean }>;
export const off: Consent = { reports: false, notes: false };

export function aiConsent(enabled: boolean): Consent {
  return enabled ? { reports: true, notes: true } : off;
}

function key(address: string) {
  const origin = privateOrigin(address);
  if (!origin) throw Error("Invalid private address");
  return preferenceKey(tokenKey(origin));
}

export async function readConsent(
  address: string,
  vault: Vault,
): Promise<Consent> {
  const value = await vault.read(key(address));
  if (value === "summaries" || value === "notes")
    return { reports: true, notes: value === "notes" };
  return off;
}

export async function saveConsent(
  address: string,
  vault: Vault,
  value: Consent,
  previousMac?: string,
) {
  const name = key(address);
  await changeAccess(async () => {
    // Only a new opt-in can move the existing Dev queue to the same Qdrant index.
    const origin = privateOrigin(address)!;
    if (value.notes && value.reports && previousMac && isRailway(origin)) {
      const current = await memoryChoice(vault);
      const previous = privateOrigin(previousMac);
      if (current && current.owner !== tokenKey(origin)) {
        if (
          !previous ||
          current.owner !== tokenKey(previous) ||
          current.mode !== "on"
        )
          throw Error("Resolve the previous memory connection first");
        await saveMemoryChoice(vault, { ...current, owner: tokenKey(origin) });
      }
    }
    if (value.reports)
      await vault.save(name, value.notes ? "notes" : "summaries");
    else await vault.remove(name);
    if (!value.notes)
      await revokeMemory(vault, tokenKey(privateOrigin(address)!));
  });
}
