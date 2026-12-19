import { cloudClient } from "../../qdrant/cloud";
import { morningIndex } from "../../qdrant/morningIndex";
import { memoryHandler, type MemoryProvider } from "../../private/memory";
import { recall } from "../../private/recall";
import { openStore } from "../../private/store";
import { reportLimits } from "../../private/limits";

export const history = [
  "Po zejściu z promu nadal mam wrażenie kołysania pod stopami.",
  "Rano pływanie w jeziorze. Na samą myśl o ciemnej wodzie czuję strach.",
  "Po zejściu ze statku kołysanie już całkowicie minęło.",
  "Pierwsze zawody w jeziorze, ciemna woda zupełnie mnie nie stresuje.",
  "Bardzo trudno było mi zasnąć przez hałas samochodów.",
  "Basen zamknięty. Zamiast pływania mam dziś bieganie.",
];
export const queries = [
  "Jestem już na lądzie po rejsie, a wciąż czuję jakby podłoga falowała.",
  "Boję się wejść na poranny trening do jeziora, bo nie widać dna.",
  "W nocy obudził mnie skurcz lewej łydki, nadal boli.",
];
export const expected = [0, 1, null];
export function trial() {
  const store = openStore(":memory:");
  const token = store.pair(store.issueCode())!;
  const cloud = cloudClient(process.env.QDRANT_URL, process.env.QDRANT_API_KEY);
  const name = "deja_vu_probe_" + crypto.randomUUID();
  const limits = reportLimits(process.env);
  limits.monthlyNanoUsd = Math.min(limits.monthlyNanoUsd, 400_000_000);
  if (!process.env.OPENAI_API_KEY) throw Error("Missing provider");
  const provider: MemoryProvider = {
    key: process.env.OPENAI_API_KEY,
    send: fetch,
    limits,
    cloud: (method, path, body) => {
      if (!path.startsWith(morningIndex.collection + "/"))
        throw Error("Unexpected collection");
      return cloud(
        method,
        name + path.slice(morningIndex.collection.length),
        body,
      );
    },
  };
  const scope = crypto.randomUUID();
  const items = [...history, ...queries].map((note) => ({
    id: crypto.randomUUID(),
    revision: 1,
    note,
  }));
  const refs = items.map(({ id, revision }) => ({ id, revision }));
  function request(body: object) {
    return new Request("https://fictional.local", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ consent: "openai-v1", ...body }),
    });
  }
  async function evaluate() {
    if (
      (await cloud("PUT", name, {
        vectors: { size: morningIndex.size, distance: morningIndex.distance },
      })) !== true
    )
      throw Error("Probe unavailable");
    try {
      const code = await memoryHandler(store, provider)(
        request({ operation: "upsert", scope, items }),
        token,
      );
      if (code !== 204) throw Error("Embedding " + code);
      for (const [i, current] of queries.entries()) {
        const start = performance.now();
        async function run(body: object) {
          const result = await recall(request(body), store, provider, token);
          if (!result.ok) throw Error("Recall " + result.status);
          return result.json();
        }
        const { candidates } = await run({
          operation: "search",
          scope,
          current: refs[history.length + i],
          candidates: refs.slice(0, history.length),
        });
        const ranked = candidates.map((c: { id: string }) =>
          items.findIndex((row) => row.id === c.id),
        );
        const { index } = await run({
          operation: "verify",
          current,
          candidates: ranked.map((j: number) => history[j]),
        });
        const selected = index === null ? null : ranked[index];
        console.log({
          i,
          ranked,
          selected,
          ms: Math.round(performance.now() - start),
        });
        if (selected !== expected[i]) throw Error("Unexpected result");
      }
    } finally {
      if ((await cloud("DELETE", name)) !== true)
        throw Error("Check probe cleanup");
    }
  }
  return { store, provider, token, evaluate };
}
if (import.meta.main) {
  const { store, evaluate } = trial();
  try {
    await evaluate();
  } finally {
    console.log(store.stats(0).usage);
    store.close();
  }
}
