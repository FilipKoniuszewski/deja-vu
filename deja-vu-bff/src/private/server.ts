import type { PrivateStore } from "./store";

function reply(status: number, body?: { token: string }) {
  const headers = { "Cache-Control": "no-store" };
  return body
    ? Response.json(body, { status, headers })
    : new Response(null, { status, headers });
}

// This listener has no plaintext mode and never handles report content.
export function servePrivate(
  store: PrivateStore,
  options: { hostname: string; port: number; cert: string; key: string },
) {
  const { hostname, port, cert, key } = options;
  if (!cert.trim() || !key.trim())
    throw new Error("TLS certificate and key required");
  return Bun.serve({
    hostname,
    port,
    tls: { cert, key },
    development: false,
    maxRequestBodySize: 1024,
    error: () => reply(500),
    async fetch(request) {
      const url = new URL(request.url);
      if (url.protocol !== "https:" || url.search) return reply(400);
      if (url.pathname === "/v1/pair") {
        if (request.method !== "POST") return reply(405);
        if (
          request.headers.get("content-type")?.split(";")[0] !==
          "application/json"
        )
          return reply(415);
        const body = await request.json().catch(() => null);
        const code = body?.code;
        if (typeof code !== "string" || !/^[a-f0-9]{20}$/.test(code))
          return reply(400);
        const token = store.pair(code);
        return token ? reply(201, { token }) : reply(401);
      }
      if (url.pathname !== "/v1/device") return reply(404);
      if (request.method !== "GET") return reply(405);
      const token = /^Bearer ([a-f0-9]{64})$/.exec(
        request.headers.get("authorization") ?? "",
      )?.[1];
      return reply(token && store.accepts(token) ? 204 : 401);
    },
  });
}
