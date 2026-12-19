import { createHash } from "node:crypto";
import { z } from "zod";
import type { cloudClient } from "../qdrant/cloud";
import { morningIndex } from "../qdrant/morningIndex";
import type { Provider } from "./generate";
import type { PrivateStore } from "./store";

const item = z
  .object({
    id: z.string().uuid(),
    revision: z.number().int().positive().safe(),
  })
  .strict();
const scope = z.string().uuid();
const batch = z.discriminatedUnion("operation", [
  z
    .object({
      operation: z.literal("upsert"),
      scope,
      consent: z.literal("openai-v1"),
      items: z
        .array(item.extend({ note: z.string().trim().min(1).max(240) }))
        .min(1)
        .max(16),
    })
    .strict(),
  z
    .object({
      operation: z.literal("delete"),
      scope,
      items: z.array(item).min(1).max(16),
    })
    .strict(),
]);
const stored = z.array(
  z.object({
    id: z.string(),
    payload: z.object({ revision: z.number().int().positive().safe() }),
  }),
);
const completed = z.object({ status: z.literal("completed") });
const embedding = z.object({
  index: z.number().int(),
  embedding: z.array(z.number().finite()).length(morningIndex.size),
});
const nanoPerToken = 130;
const path = morningIndex.collection + "/points";

// The installation secret stays out of Qdrant. Distinct scopes cannot target each other's IDs.
export function pointId(scope: string, id: string) {
  const hex = createHash("sha256")
    .update(scope + "/" + id)
    .digest("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join("-");
}

export type MemoryProvider = Provider & {
  cloud: ReturnType<typeof cloudClient>;
};

export function memoryHandler(store: PrivateStore, provider: MemoryProvider) {
  // One private listener serializes cloud writes, including retries after client timeouts.
  let busy = false;
  return async (request: Request, token: string) => {
    const allowed = () => !request.signal.aborted && store.accepts(token);
    if (!allowed()) return 401;
    if (request.method !== "POST") return 405;
    if (
      request.headers.get("content-type")?.split(";")[0] !== "application/json"
    )
      return 415;
    const parsed = batch.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return 400;
    const data = parsed.data;
    const ids = data.items.map((row) => pointId(data.scope, row.id));
    if (new Set(ids).size !== ids.length) return 400;
    if (busy) return 409;
    if (!allowed()) return 401;
    busy = true;
    try {
      if (data.operation === "delete") {
        completed.parse(
          await provider.cloud("POST", path + "/delete?wait=true", {
            points: ids,
          }),
        );
        return 204;
      }
      const existing = stored.parse(
        await provider.cloud("POST", path, {
          ids,
          with_payload: ["revision"],
          with_vector: false,
        }),
      );
      const revisions = new Map(
        existing.map((row) => [row.id, row.payload.revision]),
      );
      const changes = data.items.map((row, i) => ({ ...row, point: ids[i] }));
      if (changes.some((row) => (revisions.get(row.point) ?? 0) > row.revision))
        return 409;
      const pending = changes.filter(
        (row) => revisions.get(row.point) !== row.revision,
      );
      if (!allowed()) return 401;
      if (!pending.length) return 204;

      const input = pending.map((row) => row.note);
      const estimate =
        input.reduce((n, text) => n + Buffer.byteLength(text), 0) *
        nanoPerToken;
      const hold = store.reserveEmbedding(provider.limits, estimate);
      if (!hold) return 429;
      const start = performance.now();
      const response = await provider.send(
        "https://api.openai.com/v1/embeddings",
        {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.any([request.signal, AbortSignal.timeout(30000)]),
          headers: {
            Authorization: "Bearer " + provider.key,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ model: morningIndex.model, input }),
        },
      );
      if (!response.ok) return 503;
      const result = await response.json();
      const tokens = z
        .number()
        .int()
        .positive()
        .safe()
        .parse(result.usage?.total_tokens);
      store.settle(hold, {
        model: morningIndex.model,
        promptVersion: "morning-embedding-v1",
        inputTokens: tokens,
        cachedTokens: 0,
        outputTokens: 0,
        costNanoUsd: tokens * nanoPerToken,
        latencyMs: Math.round(performance.now() - start),
      });
      if (!allowed()) return 401;
      if (result.model !== morningIndex.model) return 503;
      const vectors = z
        .array(embedding)
        .length(pending.length)
        .parse(result.data)
        .sort((a, b) => a.index - b.index);
      if (vectors.some((v, i) => v.index !== i || !v.embedding.some(Boolean)))
        return 503;
      const points = pending.map(({ point, revision }, i) => ({
        id: point,
        vector: vectors[i].embedding,
        payload: { revision },
      }));
      completed.parse(
        await provider.cloud("PUT", path + "?wait=true", { points }),
      );
      return allowed() ? 204 : 401;
    } catch {
      return 503;
    } finally {
      busy = false;
    }
  };
}
