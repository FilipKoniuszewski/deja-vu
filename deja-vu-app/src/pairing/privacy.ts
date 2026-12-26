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

function macOwner(owner: string) {
  return owner.startsWith("private.") && !/\.up\.railway\.app$/.test(owner);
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
    // Only a new opt-in can move an index to another backend. Railway uses the
    // production collection of every earlier Mac listener, so the index moves
    // in place, including a pending removal. The Dev listener has its own
    // collection, so it indexes every note again under the same scope.
    const origin = privateOrigin(address)!;
    if (
      value.notes &&
      value.reports &&
      previousMac &&
      privateOrigin(previousMac)
    ) {
      const current = await memoryChoice(vault);
      const owner = tokenKey(origin);
      if (current && current.owner !== owner) {
        if (!isRailway(origin))
          await saveMemoryChoice(vault, {
            ...current,
            owner,
            mode: "on",
            reindex: true,
          });
        else if (macOwner(current.owner))
          await saveMemoryChoice(vault, { ...current, owner });
        else throw Error("Resolve the previous memory connection first");
      }
    }
    if (value.reports)
      await vault.save(name, value.notes ? "notes" : "summaries");
    else await vault.remove(name);
    if (!value.notes)
      await revokeMemory(vault, tokenKey(privateOrigin(address)!));
  });
}
