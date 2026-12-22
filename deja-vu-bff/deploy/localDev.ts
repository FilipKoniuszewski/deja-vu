import { homedir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";

// Keep the existing Mac listener and its paired devices intact during rollout.
const command = process.argv[2] ?? "serve";
if (!["serve", "pair", "stats", "revoke"].includes(command))
  throw Error("Choose serve, pair, stats or revoke");
const file = join(homedir(), ".local/share/dejavu-railway/dev.env");
const config = parseEnv(await Bun.file(file).text());
const enabled = !!config.OPENAI_API_KEY && !!config.QDRANT_API_KEY;
const child = Bun.spawn([
  process.execPath,
  ...(command === "serve" ? ["--watch"] : []),
  "src/private/index.ts",
  command,
], {
  env: {
    ...process.env,
    OPENAI_API_KEY: config.OPENAI_API_KEY ?? "",
    QDRANT_API_KEY: config.QDRANT_API_KEY ?? "",
    PRIVATE_REPORTS_ENABLED: String(enabled),
    PRIVATE_MEMORY_ENABLED: String(enabled),
    PRIVATE_DATA_DIR: join(homedir(), "Library/Application Support/DejaVuBFF-Dev"),
    PRIVATE_PORT: "3444",
    RAILWAY_ENVIRONMENT_NAME: "development",
    REPORT_MONTHLY_USD: "1",
  },
  stdin: "inherit",
  stdout: "inherit",
  stderr: "inherit",
});
process.exit(await child.exited);
