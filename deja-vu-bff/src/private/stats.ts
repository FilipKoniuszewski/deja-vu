import type { PrivateStore } from "./store";

type Stats = ReturnType<PrivateStore["stats"]>;

const usd = (nano: number) => "$" + (nano / 1e9).toFixed(4);
const time = (at: number) =>
  new Date(at).toLocaleString("en-GB", {
    dateStyle: "short",
    timeStyle: "short",
  });

// Print totals and content-free validation findings for the terminal.
export function formatStats(
  { usage, open, rejected, warnings, findings, devices }: Stats,
  days: number,
) {
  const lines = [
    `Last ${days} days`,
    `Paired devices     ${devices}`,
    `Provider calls     ${usage.calls}`,
    `Tokens             ${usage.inputTokens} in (${usage.cachedTokens} cached) · ${usage.outputTokens} out`,
    `Estimated cost     ${usd(usage.costNanoUsd)}`,
    `Mean latency       ${usage.latencyMs} ms`,
    `Rejected drafts    ${rejected}`,
    `Warnings           ${warnings}`,
  ];
  if (open.attempts)
    lines.push(
      `Unsettled          ${open.attempts} (${usd(open.reservedNanoUsd)} reserved)`,
    );
  if (findings.length) {
    lines.push("", "Recent findings");
    for (const r of findings) {
      const place = r.section
        ? ` ${r.section}${r.sentence == null ? "" : " #" + (r.sentence + 1)}`
        : "";
      const detail = [
        r.source && "source " + r.source,
        r.term && "term " + JSON.stringify(r.term),
      ]
        .filter(Boolean)
        .join(" · ");
      lines.push(
        `${time(r.recordedAt)}  ${r.promptVersion}  ${r.severity === "warning" ? "warn" : "REJECT"}  ${r.reason}${place}${detail ? "  " + detail : ""}`,
      );
    }
  }
  return lines.join("\n");
}
