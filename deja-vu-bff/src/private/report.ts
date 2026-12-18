import { requestSchema } from "./context";
import { generate, type Provider } from "./generate";
import type { PrivateStore } from "./store";
import { draft, evidence, validate } from "./writer";

const fallback = (status: number) =>
  Response.json(
    { fallback: true },
    { status, headers: { "Cache-Control": "no-store" } },
  );

export async function report(
  request: Request,
  store: PrivateStore,
  provider: Provider,
  token: string,
) {
  if (request.method !== "POST") return fallback(405);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return fallback(415);
  const body = await request.json().catch(() => null);
  if (!body) return fallback(400);
  try {
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) return fallback(422);
    const { id, mode, day, context } = parsed.data;
    const sources = evidence(context);
    if (
      !Array.from(sources.values()).some((s) => s.section === "today") ||
      sources.size > 100
    )
      return fallback(422);
    if (request.signal.aborted || !store.accepts(token)) return fallback(401);
    const result = await generate(
      store,
      provider,
      { id, mode, day },
      draft(sources),
    );
    if (result.error) {
      switch (result.error) {
        case "date":
          return fallback(422);
        case "daily":
        case "budget":
          return fallback(429);
        case "duplicate":
          return fallback(409);
        default:
          return fallback(503);
      }
    }
    if (!store.accepts(token)) return fallback(401);
    const output = validate(result.text, sources);
    return output
      ? Response.json(
          { id, ...output },
          { headers: { "Cache-Control": "no-store" } },
        )
      : fallback(502);
  } catch {
    return fallback(503);
  }
}
