import { isEmbeddedLaunch, updateId } from "expo-updates";

export const releaseLabel = __DEV__
  ? "Déjà Vu Dev"
  : isEmbeddedLaunch || !updateId
    ? "Déjà Vu · Built-in"
    : `Déjà Vu · OTA · ${updateId.slice(0, 7)}`;
