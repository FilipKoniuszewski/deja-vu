import { z } from "zod";

type Transport = (url: string, init: RequestInit) => Promise<Response>;

export function cloudClient(
  endpoint: string | undefined,
  key: string | undefined,
  send: Transport = fetch,
) {
  const url = endpoint && URL.canParse(endpoint) ? new URL(endpoint) : null;
  if (
    !url ||
    url.protocol !== "https:" ||
    !url.hostname.endsWith(".cloud.qdrant.io") ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/" ||
    (url.port && url.port !== "6333") ||
    !key?.trim()
  ) {
    throw new Error("Check QDRANT_URL and QDRANT_API_KEY");
  }
  url.port = "6333";
  const origin = url.origin;

  return async (
    method: "GET" | "PUT" | "POST" | "DELETE",
    path: string,
    body?: unknown,
  ) => {
    let response: Response;
    try {
      response = await send(origin + "/collections/" + path, {
        method,
        redirect: "error",
        signal: AbortSignal.timeout(15000),
        headers: { "api-key": key, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch {
      throw new Error("Qdrant connection failed");
    }
    if (!response.ok) throw new Error(`Qdrant HTTP ${response.status}`);
    const data = await response.json().catch(() => null);
    if (!data || data.status !== "ok")
      throw new Error("Invalid Qdrant response");
    return data.result as unknown;
  };
}

const topHit = z.object({
  points: z.array(z.object({ id: z.string() })).length(1),
});

// Keep the smoke test independent of the embedding model and personal collections.
export async function checkCloud(request: ReturnType<typeof cloudClient>) {
  const name = "deja_vu_probe_" + crypto.randomUUID();
  const id = crypto.randomUUID();
  const vector = [1, 0];
  const created = await request("PUT", name, {
    vectors: { size: 2, distance: "Cosine" },
  });
  if (created !== true) throw new Error("Collection creation unconfirmed");
  try {
    await request("PUT", name + "/points?wait=true", {
      points: [
        { id, vector },
        { id: crypto.randomUUID(), vector: [0, 1] },
      ],
    });
    const result = await request("POST", name + "/points/query", {
      query: vector,
      limit: 1,
    });
    const hit = topHit.safeParse(result);
    if (!hit.success || hit.data.points[0].id !== id)
      throw new Error("Unexpected Qdrant match");
  } finally {
    if ((await request("DELETE", name)) !== true)
      throw new Error("Collection cleanup unconfirmed");
  }
}

if (import.meta.main) {
  try {
    await checkCloud(
      cloudClient(process.env.QDRANT_URL, process.env.QDRANT_API_KEY),
    );
    console.log(
      "Qdrant fictional write, nearest match and collection cleanup passed.",
    );
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "Qdrant check failed",
    );
    process.exitCode = 1;
  }
}
