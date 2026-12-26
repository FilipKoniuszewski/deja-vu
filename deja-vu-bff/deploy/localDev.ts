import { homedir } from "node:os";
import { join } from "node:path";

// Run the Dev backend on the Mac. Bun loads keys and TLS settings from .env.
// Production runs on Railway with its own variables.
const command = process.argv[2] ?? "serve";
if (!["serve", "pair", "stats", "revoke"].includes(command))
  throw Error("Choose serve, pair, stats or revoke");
const enabled = !!process.env.OPENAI_API_KEY && !!process.env.QDRANT_API_KEY;
const child = Bun.spawn(
  [
    process.execPath,
    ...(command === "serve" ? ["--watch"] : []),
    "src/private/index.ts",
    command,
  ],
  {
    env: {
      ...process.env,
      PRIVATE_REPORTS_ENABLED: String(enabled),
      PRIVATE_MEMORY_ENABLED: String(enabled),
      PRIVATE_DATA_DIR: join(
        homedir(),
        "Library/Application Support/DejaVuBFF-Dev",
      ),
      PRIVATE_PORT: "3444",
      RAILWAY_ENVIRONMENT_NAME: "development",
      REPORT_MONTHLY_USD: "1",
    },
    stdin: "inherit",
    stdout: "inherit",
    stderr: "inherit",
  },
);
process.exit(await child.exited);
