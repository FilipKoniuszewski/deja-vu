function installedRelease() {
  // A Dev client may predate OTA support. Only Release needs native updates.
  if (__DEV__) return "Déjà Vu Dev";
  const { isEmbeddedLaunch, updateId } =
    require("expo-updates") as typeof import("expo-updates");
  return isEmbeddedLaunch || !updateId
    ? "Déjà Vu · Built-in"
    : `Déjà Vu · OTA · ${updateId.slice(0, 7)}`;
}

export const releaseLabel = installedRelease();
