import { changeAccess } from "./access";
import type { Vault } from "./client";
import { privateOrigin, tokenKey, preferenceKey } from "./origin";

export type Consent = Readonly<{ reports: boolean; notes: boolean }>;
export const off: Consent = { reports: false, notes: false };

export function changeConsent(
  current: Consent,
  field: keyof Consent,
  enabled: boolean,
): Consent {
  if (field === "reports")
    return enabled
      ? { reports: true, notes: current.reports && current.notes }
      : off;
  return current.reports ? { reports: true, notes: enabled } : off;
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
) {
  const name = key(address);
  await changeAccess(() =>
    value.reports
      ? vault.save(name, value.notes ? "notes" : "summaries")
      : vault.remove(name),
  );
}
