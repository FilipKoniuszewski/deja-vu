import { useState, useEffect, useRef } from "react";
import { Pressable, Text, View } from "react-native";
import { colors as c } from "../colors";
import { readReplay } from "./replay";

export function ReplayCheck() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const current = useRef<AbortController | null>(null);
  useEffect(() => () => current.current?.abort(), []);
  async function run() {
    if (current.current) return;
    const controller = new AbortController();
    current.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const r = await readReplay(controller.signal);
      if (controller.signal.aborted) return;
      const lines = [
        `Eligible mornings ${r.eligible} of 30 · With matches ${r.matched}`,
        `Local checks · 3 s limit reached ${r.deadlines} · Failed checks ${r.failures}`,
        `Training observations ${r.observations} · Power or pace ${r.measured}`,
        `Paired difficulty comparisons ${r.pairedRatings}`,
      ];
      const { sparse, tied, conflict, qualified } = r.difficulty;
      const checked = sparse + tied + conflict + qualified;
      lines.push(
        `Mornings checked for difficulty (3+ comparable pairs) · ${checked}`,
      );
      if (sparse)
        lines.push(`Too few pairs with two usable ratings · ${sparse}`);
      if (tied) lines.push(`Equal counts of harder sessions · ${tied}`);
      if (conflict)
        lines.push(`Rated pairs did not confirm the HR contrast · ${conflict}`);
      if (qualified > r.pairedRatings)
        lines.push(`Eligible but not shown · ${qualified - r.pairedRatings}`);
      if (r.incompleteRatings)
        lines.push(`Mornings with rating read errors ${r.incompleteRatings}`);
      lines.push(
        `Paired HR alternatives ${r.heartSpread}`,
        `Mornings with an exact repeat skipped ${r.repeats}`,
      );
      if (r.observations)
        lines.push(
          `Same sport and comparison type as in the previous 5 days ${r.recurring} of ${r.observations}`,
        );
      setMessage(lines.join("\n"));
    } catch {
      if (!controller.signal.aborted)
        setMessage("Couldn’t read training history. Try again.");
    } finally {
      current.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return (
    <View style={{ gap: 6 }}>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={run}
        style={{ paddingVertical: 12 }}
      >
        <Text style={{ color: c.easier, fontSize: 16, fontWeight: "600" }}>
          {busy ? "Checking earlier mornings…" : "Check the last 30 mornings"}
        </Text>
      </Pressable>
      <Text style={{ color: c.muted, fontSize: 15 }}>
        Local simulation with sleep, HRV, workouts and difficulty ratings. Uses
        current records and a 3 s limit per matched morning. Excludes today, AI
        and morning notes. No reports are saved.
      </Text>
      {!!message && (
        <Text style={{ color: c.text, fontSize: 16 }}>{message}</Text>
      )}
    </View>
  );
}
