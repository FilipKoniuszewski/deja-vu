// Treat unrecognised app inputs as native. Compare against the installed
// runtime, not the last OTA or the previous commit.
export function releaseKind(base, paths) {
  if (!base) return "native";
  return paths.every((path) =>
    /^(App\.tsx|index\.ts|src\/.+\.[jt]sx?|assets\/(?!brand\/).+\.(png|jpg|webp))$/.test(
      path,
    ),
  )
    ? "ota"
    : "native";
}
