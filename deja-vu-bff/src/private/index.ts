import { cloudClient } from "../qdrant/cloud";
import { mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { reportLimits } from "./limits";
import { servePrivate } from "./server";
import { formatStats } from "./stats";
import { openStore } from "./store";

process.umask(0o077);
const directory =
  process.env.PRIVATE_DATA_DIR ??
  join(homedir(), "Library", "Application Support", "DejaVuBFF");
if (!isAbsolute(directory)) throw Error("PRIVATE_DATA_DIR must be absolute");
mkdirSync(directory, { recursive: true, mode: 0o700 });
const store = openStore(join(directory, "private.sqlite"));
const command = process.argv[2];
if (command === "serve") {
  const { TLS_CERT_FILE, TLS_KEY_FILE, PRIVATE_HOST, PRIVATE_PORT } =
    process.env;
  if (!TLS_CERT_FILE || !TLS_KEY_FILE)
    throw new Error("Set TLS_CERT_FILE and TLS_KEY_FILE");
  // Pairing alone never enables paid requests or authorizes data transfers.
  const enabled = process.env.PRIVATE_REPORTS_ENABLED === "true";
  const key = process.env.OPENAI_API_KEY?.trim();
  const memory = process.env.PRIVATE_MEMORY_ENABLED === "true";
  if ((enabled || memory) && !key) throw Error("Missing OpenAI configuration");
  const server = servePrivate(store, {
    memory:
      memory && key
        ? {
            key,
            limits: reportLimits(process.env),
            send: fetch,
            cloud: cloudClient(
              process.env.QDRANT_URL,
              process.env.QDRANT_API_KEY,
            ),
          }
        : undefined,
    provider:
      enabled && key
        ? { key, limits: reportLimits(process.env), send: fetch }
        : undefined,
    hostname: PRIVATE_HOST ?? "127.0.0.1",
    port: Number(PRIVATE_PORT ?? 3443),
    cert: readFileSync(TLS_CERT_FILE, "utf8"),
    key: readFileSync(TLS_KEY_FILE, "utf8"),
  });
  setInterval(store.sweep, 60 * 60_000);
  console.log(server.url.href);
} else {
  try {
    if (command === "pair") {
      if (!process.stdout.isTTY)
        throw new Error("Use an interactive terminal for pairing");
      console.log("Single-use code (5 minutes)", store.issueCode());
    } else if (command === "revoke") store.revokeAll();
    else if (command === "stats")
      console.log(formatStats(store.stats(Date.now() - 30 * 86_400_000), 30));
    else throw new Error("Choose serve, pair, revoke or stats");
  } finally {
    store.close();
  }
}
