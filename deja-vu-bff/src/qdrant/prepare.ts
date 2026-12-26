import { z } from "zod";
import { cloudClient } from "./cloud";
import { morningIndex } from "./morningIndex";

const exists = z.object({ exists: z.boolean() });
const config = z.object({
  config: z.object({
    params: z.object({
      vectors: z.object({
        size: z.literal(morningIndex.size),
        distance: z.literal(morningIndex.distance),
      }),
    }),
  }),
});

export async function prepareMorningIndex(
  request: ReturnType<typeof cloudClient>,
) {
  const { collection, size, distance } = morningIndex;
  const state = exists.safeParse(await request("GET", collection + "/exists"));
  if (!state.success) throw Error("Cannot determine morning collection state");
  if (!state.data.exists) {
    const created = await request("PUT", collection, {
      vectors: { size, distance },
    });
    if (created !== true)
      throw Error("Morning collection creation unconfirmed");
  }
  if (!config.safeParse(await request("GET", collection)).success)
    throw Error("Unexpected morning collection configuration");
  return state.data.exists ? "verified" : "created";
}

if (import.meta.main) {
  try {
    const request = cloudClient(
      process.env.QDRANT_URL,
      process.env.QDRANT_API_KEY,
    );
    const status = await prepareMorningIndex(request);
    console.log(
      `${morningIndex.collection} ${status} for ${morningIndex.model}`,
    );
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "Qdrant setup failed",
    );
    process.exitCode = 1;
  }
}
