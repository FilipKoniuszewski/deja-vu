// The same per-morning budget applies in a live report and in local replay.
export const comparisonLimitMs = 3000;
export type ComparisonStatus = "completed" | "deadline" | "failed";

export async function localComparison<T>(
  parent: AbortSignal,
  run: (signal: AbortSignal) => Promise<T>,
  limitMs = comparisonLimitMs,
) {
  if (parent.aborted) return { status: "cancelled" } as const;
  const expires = performance.now() + limitMs;
  const child = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel!: () => void;
  const stop = new Promise<{ status: "deadline" | "cancelled" }>((resolve) => {
    cancel = () => resolve({ status: "cancelled" });
    timer = setTimeout(() => resolve({ status: "deadline" }), limitMs);
  });
  parent.addEventListener("abort", cancel);
  try {
    const start = async () => run(child.signal);
    const task = start().then(
      (value) => ({ status: "completed" as const, value }),
      () => ({ status: "failed" as const }),
    );
    const result = await Promise.race([task, stop]);
    if (parent.aborted) return { status: "cancelled" } as const;
    // A long synchronous pass can delay the timer past the deadline.
    if (performance.now() >= expires) return { status: "deadline" } as const;
    return result;
  } finally {
    clearTimeout(timer);
    parent.removeEventListener("abort", cancel);
    child.abort();
  }
}
