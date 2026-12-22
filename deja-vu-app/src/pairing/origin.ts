export function privateOrigin(value: string) {
  if (!/^https:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(value)) return null;
  try {
    const url = new URL(value);
    return url.port === "0" ? null : url.origin;
  } catch {
    return null;
  }
}

export function backendAddress(
  dev: boolean,
  mac?: string,
  production?: string,
) {
  if (dev) {
    const local = mac && privateOrigin(mac);
    if (!local || isRailway(local)) return undefined;
    const url = new URL(local);
    url.port = "3444";
    return url.origin;
  }
  if (!production) return mac;
  const origin = privateOrigin(production);
  return origin && isRailway(origin) ? origin : undefined;
}

export function isRailway(origin: string) {
  return /^https:\/\/[a-z0-9-]+\.up\.railway\.app$/.test(origin);
}

export const macAddress = process.env.EXPO_PUBLIC_PRIVATE_BFF_URL;
export const privateAddress = backendAddress(
  typeof __DEV__ !== "undefined" && __DEV__,
  macAddress,
  process.env.EXPO_PUBLIC_PRODUCTION_RAILWAY_URL,
);

export const memoryEnabled =
  process.env.EXPO_PUBLIC_PRIVATE_MEMORY_ENABLED === "true";

// A preview choice never grants permission to transfer data.
export const reportsEnabled =
  process.env.EXPO_PUBLIC_PRIVATE_REPORTS_ENABLED === "true";
export function preferenceKey(tokenKey: string, live = reportsEnabled) {
  return (live ? "aiConsent.live.v3." : "aiConsent.preview.v3.") + tokenKey;
}

export function tokenKey(origin: string) {
  return "private." + origin.slice(8).replace(":", "_");
}
