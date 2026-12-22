import type { Vault } from "../pairing/client";

// One local queue belongs to one HTTPS origin at a time. Keep its random
// namespace until all outstanding removals have been acknowledged.
const key = "semanticMemory.openai.v1";
type Choice = {
  owner: string;
  scope: string;
  backfill?: boolean;
  // Set when the index moves to a backend with a different collection.
  reindex?: boolean;
  mode: "on" | "removing";
};

export async function memoryChoice(vault: Vault): Promise<Choice | null> {
  const raw = await vault.read(key);
  if (raw === null) return null;
  const c = JSON.parse(raw);
  if (
    !c ||
    typeof c.owner !== "string" ||
    typeof c.scope !== "string" ||
    !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(c.scope) ||
    !["on", "removing"].includes(c.mode)
  )
    throw Error("Invalid memory permission");
  return c;
}

export async function saveMemoryChoice(vault: Vault, choice: Choice | null) {
  if (choice) await vault.save(key, JSON.stringify(choice));
  else await vault.remove(key);
}

export async function revokeMemory(vault: Vault, owner: string) {
  const current = await memoryChoice(vault);
  if (current?.owner === owner && current.mode === "on")
    await saveMemoryChoice(vault, { ...current, mode: "removing" });
}
