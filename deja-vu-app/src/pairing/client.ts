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

type Vault = {
  read(key: string): Promise<string | null>;
  save(key: string, token: string): Promise<void>;
  remove(key: string): Promise<void>;
};

export function privateOrigin(value: string) {
  if (!/^https:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(value)) return null;
  try {
    const url = new URL(value);
    return url.port === "0" ? null : url.origin;
  } catch {
    return null;
  }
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
  const key = "private." + origin.slice(8).replace(":", "_");
  let token: string | null;
  try {
    if (action === "forget") {
      await vault.remove(key);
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
        await vault.remove(key);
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
      await vault.save(key, result.token);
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
