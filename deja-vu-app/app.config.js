module.exports = ({ config }) => {
  const projectId = process.env.DEJAVU_PROJECT_ID;
  const runtime = process.env.DEJAVU_IOS_RUNTIME;
  if (!projectId && !runtime) return { ...config, updates: { enabled: false } };
  if (
    !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(projectId) ||
    !/^[\da-f]{40}$/.test(runtime)
  ) {
    throw Error("Invalid Expo project or iOS runtime");
  }
  return {
    ...config,
    extra: { ...config.extra, eas: { projectId } },
    runtimeVersion: runtime,
    updates: {
      enabled: true,
      url: "https://u.expo.dev/" + projectId,
      requestHeaders: { "expo-channel-name": "production" },
    },
  };
};
