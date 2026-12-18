export function privateOrigin(value: string) {
  if (!/^https:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(value)) return null;
  try {
    const url = new URL(value);
    return url.port === "0" ? null : url.origin;
  } catch {
    return null;
  }
}

export function preferenceKey(tokenKey: string) {
  return "reportConsent.v1." + tokenKey;
}

export function tokenKey(origin: string) {
  return "private." + origin.slice(8).replace(":", "_");
}
