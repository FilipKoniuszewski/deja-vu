import { recall } from "./recall";
import { memoryHandler, type MemoryProvider } from "./memory";
import { report } from "./report";
import type { Provider } from "./generate";
import type { PrivateStore } from "./store";

function reply(status: number, body?: { token: string }) {
  const headers = { "Cache-Control": "no-store" };
  return body
    ? Response.json(body, { status, headers })
    : new Response(null, { status, headers });
}

// Report generation requires an explicitly configured provider.
export function servePrivate(
  store: PrivateStore,
  options: {
    hostname: string;
    port: number;
    provider?: Provider;
    memory?: MemoryProvider;
  } & ({ cert: string; key: string } | { railwayDomain: string }),
) {
  const { hostname, port } = options;
  const edge = "railwayDomain" in options;
  if (edge && !/^[a-z0-9-]+\.up\.railway\.app$/.test(options.railwayDomain))
    throw new Error("Invalid Railway domain");
  if (!edge && (!options.cert.trim() || !options.key.trim()))
    throw new Error("TLS certificate and key required");
  const memory = options.memory && memoryHandler(store, options.memory);
  return Bun.serve({
    hostname,
    port,
    tls: edge ? undefined : { cert: options.cert, key: options.key },
    development: false,
    maxRequestBodySize: options.provider || memory ? 64 * 1024 : 1024,
    idleTimeout: 75,
    error: () => reply(500),
    async fetch(request) {
      const url = new URL(request.url);
      if (url.search) return reply(400);
      if (edge) {
        if (url.pathname === "/healthz" && request.method === "GET")
          return reply(200);
        if (
          url.host !== options.railwayDomain ||
          request.headers.get("x-forwarded-proto") !== "https" ||
          !request.headers.get("x-railway-request-id")
        ) return reply(400);
      } else if (url.protocol !== "https:") return reply(400);
      if (url.pathname === "/v1/pair") {
        if (request.method !== "POST") return reply(405);
        if (
          request.headers.get("content-type")?.split(";")[0] !==
          "application/json"
        )
          return reply(415);
        const bytes = await request.arrayBuffer();
        if (bytes.byteLength > 1024) return reply(413);
        const body = await new Response(bytes).json().catch(() => null);
        const code = body?.code;
        if (typeof code !== "string" || !/^[a-f0-9]{20}$/.test(code))
          return reply(400);
        const token = store.pair(code);
        return token ? reply(201, { token }) : reply(401);
      }

      const token = /^Bearer ([a-f0-9]{64})$/.exec(
        request.headers.get("authorization") ?? "",
      )?.[1];
      if (url.pathname === "/v1/recall" && options.memory)
        return token
          ? recall(request, store, options.memory, token)
          : reply(401);
      if (url.pathname === "/v1/memory" && memory)
        return reply(token ? await memory(request, token) : 401);
      if (url.pathname === "/v1/reports" && options.provider) {
        if (!token || !store.accepts(token)) return reply(401);
        return report(request, store, options.provider, token);
      }
      if (url.pathname !== "/v1/device") return reply(404);
      if (request.method !== "GET") return reply(405);
      return reply(token && store.accepts(token) ? 204 : 401);
    },
  });
}
