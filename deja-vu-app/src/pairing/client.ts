import { revokeMemory } from "../sync/permission";
import { changeAccess } from "./access";
import { privateOrigin, tokenKey, preferenceKey } from "./origin";
type Send = (
  url: string,
  init: {
    method: "POST" | "GET";
    redirect: "error";
    credentials: "omit";
    signal: AbortSignal;
    headers: Record<string, string>;
    body?: string;
  },
) => Promise<{ status: number; json(): Promise<unknown> }>;

export type Vault = {
  read(key: string): Promise<string | null>;
  save(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
};

export { privateOrigin } from "./origin";

async function clearPermissions(vault: Vault, key: string) {
  await revokeMemory(vault, key);
  await vault.remove(preferenceKey(key, true));
  await vault.remove("reportConsent.live.v1." + key);
  await vault.remove("reportConsent.live.v2." + key);
  await vault.remove("reportConsent.v1." + key);
  await vault.remove(preferenceKey(key, false));
}

export async function forget(vault: Vault, key: string) {
  await changeAccess(async () => {
    await clearPermissions(vault, key);
    await vault.remove(key);
  });
}

export type Action = "load" | "pair" | "check" | "forget";
export type State =
  | "empty"
  | "saved"
  | "verified"
  | "revoked"
  | "invalid"
  | "rejected"
  | "offline"
  | "storage"
  | "unsaved";

export async function connect(
  address: string,
  vault: Vault,
  send: Send,
  action: Action,
  signal: AbortSignal,
  code = "",
): Promise<State> {
  const origin = privateOrigin(address);
  if (!origin) return "offline";
  // The HTTPS authority scopes the Keychain entry to one host and port.
  const key = tokenKey(origin);
  let token: string | null;
  try {
    if (action === "forget") {
      await forget(vault, key);
      return "empty";
    }
    token = await vault.read(key);
  } catch {
    return "storage";
  }
  if (action === "load" || (action === "pair" && token))
    return token ? "saved" : "empty";
  const pairing = action === "pair";
  if (pairing && !/^[a-f0-9]{20}$/.test(code)) return "invalid";
  if (!pairing && !token) return "empty";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  const cancel = () => controller.abort();
  signal.addEventListener("abort", cancel);
  try {
    if (signal.aborted) return "offline";
    const response = await send(
      origin + (pairing ? "/v1/pair" : "/v1/device"),
      {
        credentials: "omit",
        redirect: "error",
        signal: controller.signal,
        ...(pairing
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ code }),
            }
          : { method: "GET", headers: { Authorization: "Bearer " + token } }),
      },
    );
    if (controller.signal.aborted) return "offline";
    if (response.status === 401) {
      if (pairing) return "rejected";
      try {
        await forget(vault, key);
      } catch {
        return "storage";
      }
      return "revoked";
    }
    if (!pairing) return response.status === 204 ? "verified" : "offline";
    if (response.status !== 201) return "offline";
    const result = (await response.json()) as { token?: unknown };
    if (
      controller.signal.aborted ||
      typeof result?.token !== "string" ||
      !/^[a-f0-9]{64}$/.test(result.token)
    )
      return "offline";
    try {
      const token = result.token;
      await changeAccess(async () => {
        await clearPermissions(vault, key);
        await vault.save(key, token);
      });
    } catch {
      return "unsaved";
    }
    return "saved";
  } catch {
    return "offline";
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}
