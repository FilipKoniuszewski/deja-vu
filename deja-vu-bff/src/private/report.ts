import { requestSchema } from "./context";
import { generate, type Provider } from "./generate";
import type { PrivateStore } from "./store";
import { draft, evidence, review } from "./writer";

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
    const prompt = draft(sources);
    const { promptVersion } = prompt;
    const result = await generate(store, provider, { id, mode, day }, prompt);
    if (result.error) {
      switch (result.error) {
        case "date":
          return fallback(422);
        case "daily":
        case "budget":
          return fallback(429);
        case "duplicate":
          return fallback(409);
        case "rejected":
          store.recordRejection({ promptVersion, reason: "provider-output" });
          return fallback(503);
        default:
          return fallback(503);
      }
    }
    if (!store.accepts(token)) return fallback(401);
    const output = review(result.text, sources);
    if ("rejected" in output) {
      store.recordRejection({ promptVersion, ...output.rejected });
      return fallback(502);
    }
    return Response.json(
      { id, ...output },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return fallback(503);
  }
}
