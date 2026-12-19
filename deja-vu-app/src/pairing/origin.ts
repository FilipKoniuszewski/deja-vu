export function privateOrigin(value: string) {
  if (!/^https:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(value)) return null;
  try {
    const url = new URL(value);
    return url.port === "0" ? null : url.origin;
  } catch {
    return null;
  }
}

// A preview choice never grants permission to transfer data.
export const reportsEnabled =
  process.env.EXPO_PUBLIC_PRIVATE_REPORTS_ENABLED === "true";
export function preferenceKey(tokenKey: string, live = reportsEnabled) {
  return (live ? "aiConsent.live.v3." : "aiConsent.preview.v3.") + tokenKey;
}

export function tokenKey(origin: string) {
  return "private." + origin.slice(8).replace(":", "_");
}
