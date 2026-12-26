import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";
import { releaseKind } from "./ios_release";

const requireSafe = (ok, message) => {
  if (!ok) throw Error(message);
};
const read = (cmd, ...args) =>
  execFileSync(cmd, args, { encoding: "utf8" }).trim();
const run = (cmd, ...args) => execFileSync(cmd, args, { stdio: "inherit" });
const sha = read("git", "rev-parse", "HEAD");
const valid = (value) => /^[0-9a-f]{40}$/.test(value);
function kind(base) {
  requireSafe(!base || valid(base), "Invalid native release reference");
  if (!base) return "native";
  const paths = read(
    "git",
    "diff",
    "--no-renames",
    "--relative",
    "--name-only",
    "-z",
    base,
    sha,
    "--",
    ".",
  );
  return releaseKind(base, paths.split("\0").filter(Boolean));
}

const id = process.argv[2];
if (id === "plan") {
  const { BASE = "", MODE, NOTES } = process.env;
  const required = kind(BASE);
  console.log("Required build:", required);
  requireSafe(
    ["preview", "native", "ota"].includes(MODE) && NOTES?.trim(),
    "Missing release inputs",
  );
  requireSafe(MODE !== "ota" || required === "ota", "Native build required");
  if (MODE !== "preview") {
    writeFileSync(
      "release.json",
      JSON.stringify({ sha, base: BASE, mode: MODE, notes: NOTES }),
    );
  }
  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (summary) {
    const next =
      MODE === "preview"
        ? "Preview only. No release requested."
        : "On the paired Mac at this commit, run `bun run ios:deploy " +
          process.env.GITHUB_RUN_ID +
          "` in deja-vu-app.";
    writeFileSync(
      summary,
      "### " +
        required +
        " · " +
        sha +
        "\n\n" +
        next +
        "\n\n" +
        NOTES.split("\n")
          .map((line) => "    " + line)
          .join("\n"),
    );
  }
} else {
  requireSafe(/^\d+$/.test(id), "Pass the numeric Frontend Deploy run ID");
  const info = JSON.parse(
    read("gh", "api", "repos/{owner}/{repo}/actions/runs/" + id),
  );
  requireSafe(
    info.path === ".github/workflows/deploy-frontend.yml" &&
      info.head_branch === "main" &&
      info.event === "workflow_dispatch" &&
      info.conclusion === "success",
    "Expected a successful Frontend Deploy request on main",
  );
  const dir = mkdtempSync(join(tmpdir(), "ios-release-"));
  let request;
  try {
    run(
      "gh",
      "run",
      "download",
      id,
      "-n",
      "ios-request-" + info.run_attempt,
      "-D",
      dir,
    );
    request = JSON.parse(readFileSync(join(dir, "release.json"), "utf8"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const { mode, notes, base } = request;
  requireSafe(
    ["native", "ota"].includes(mode) &&
      request.sha === sha &&
      !read("git", "status", "--porcelain", "--", "."),
    "Use the requested clean iOS checkout",
  );
  requireSafe(
    process.env.EXPO_PUBLIC_PRIVATE_BFF_URL?.startsWith("https://"),
    "Configure the private HTTPS backend before releasing",
  );
  const project = read("gh", "variable", "get", "EXPO_PROJECT_ID");
  const env = process.env;
  env.DEJAVU_PROJECT_ID = project;
  env.DEJAVU_IOS_RUNTIME = mode === "native" ? sha : base;
  require("../app.config.js")({ config: {} });
  const state = join(
    homedir(),
    "Library/Application Support/DejaVuSigning/target.json",
  );
  function checkInstalled() {
    const target = JSON.parse(readFileSync(state, "utf8"));
    requireSafe(
      target.installed && target.approved,
      "Missing approved Release",
    );
    const plist = join(target.approved, "Expo.plist");
    const updates = JSON.parse(
      read("plutil", "-convert", "json", "-o", "-", plist),
    );
    requireSafe(
      updates.EXUpdatesEnabled &&
        updates.EXUpdatesRuntimeVersion === env.DEJAVU_IOS_RUNTIME &&
        updates.EXUpdatesURL === "https://u.expo.dev/" + project &&
        updates.EXUpdatesRequestHeaders?.["expo-channel-name"] === "production",
      "Installed runtime mismatch",
    );
  }
  if (mode === "native") {
    run("bun", "install", "--frozen-lockfile", "--ignore-scripts");
    run("bun", "run", "expo", "prebuild", "--platform", "ios", "--no-install");
    run("pod", "install", "--project-directory=ios");
    run("bun", "run", "ios:renew", "release");
    checkInstalled();
    run("gh", "variable", "set", "IOS_NATIVE_SHA", "--body", sha);
  } else {
    requireSafe(
      kind(base) === "ota" &&
        read("gh", "variable", "get", "IOS_NATIVE_SHA") === base,
      "Native release changed. Request a new deployment.",
    );
    checkInstalled();
    run("bun", "install", "--frozen-lockfile", "--ignore-scripts");
    // Use the same public settings as the native build on this Mac.
    run(
      "bun",
      "run",
      "expo",
      "export",
      "--platform",
      "ios",
      "--output-dir",
      "dist",
    );
    run(
      "bunx",
      "eas-cli@28.5.0",
      "update",
      "--platform",
      "ios",
      "--channel",
      "production",
      "--environment",
      "production",
      "--skip-bundler",
      "--input-dir",
      "dist",
      "--message",
      notes,
      "--non-interactive",
    );
  }
}
