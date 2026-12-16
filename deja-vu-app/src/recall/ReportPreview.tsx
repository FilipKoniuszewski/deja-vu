import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors as c } from "../colors";
import { clock } from "../health/formatWorkout";
import { morningDate } from "./morningDifferences";
import { reportPreview, supportingDays, type Evidence } from "./previewContent";
import type { reportObservations } from "./reportObservations";

type Observations = ReturnType<typeof reportObservations>;

function Sources({
  item,
  evidence,
  text,
}: {
  item: Observations[number];
  evidence: Evidence;
  text: string;
}) {
  const [open, setOpen] = useState(false);
  const training = "sessions" in item;
  return (
    <View style={s.source}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityHint={
          open ? "Hide supporting dates" : "Show supporting dates"
        }
        onPress={() => setOpen(!open)}
        style={s.row}
      >
        <Text style={s.body}>{text}</Text>
        <Text style={[s.title, training && s.orange]}>{open ? "−" : "+"}</Text>
      </Pressable>
      {open &&
        supportingDays(item, evidence).map((day) => (
          <View key={day.date} style={s.day}>
            <Text style={s.date}>{morningDate.format(day.date)}</Text>
            {"workouts" in day ? (
              day.workouts.map((w) => (
                <View key={w.id} style={{ gap: 3 }}>
                  <Text style={s.note}>
                    {clock.format(w.start)} · {w.activity}
                  </Text>
                  <Text style={s.note}>
                    {w.rating?.difficulty} · {w.rating?.satisfaction}
                  </Text>
                </View>
              ))
            ) : (
              <>
                <Text style={s.note}>→ {morningDate.format(day.followUp)}</Text>
                <Text style={s.values}>
                  {day.before} → {day.after} ({day.change})
                </Text>
              </>
            )}
          </View>
        ))}
    </View>
  );
}

export function ReportPreview({
  observations,
  ...evidence
}: Evidence & { observations: Observations }) {
  const { training, recovery } = reportPreview(
    observations,
    evidence.report.horizon,
  );
  if (!training && !recovery)
    return (
      <Text style={s.note}>Not enough comparisons for a summary yet.</Text>
    );
  return (
    <View style={{ gap: 10 }}>
      {training && (
        <View style={[s.block, { borderLeftColor: c.accent }]}>
          <Text accessibilityRole="header" style={[s.title, s.orange]}>
            How training felt
          </Text>
          <Sources item={training} evidence={evidence} text={training.text} />
        </View>
      )}
      {recovery && (
        <View style={s.block}>
          <Text accessibilityRole="header" style={s.title}>
            {recovery.context}
          </Text>
          {recovery.rested && (
            <Sources
              item={recovery.rested}
              evidence={evidence}
              text={recovery.rested.text}
            />
          )}
          {recovery.metrics.map(({ observation, text }) => (
            <Sources
              key={observation.metric}
              item={observation}
              evidence={evidence}
              text={text}
            />
          ))}
          {recovery.estimated && (
            <Text style={s.note}>Includes estimated swim loads.</Text>
          )}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  block: {
    gap: 10,
    padding: 14,
    borderRadius: 12,
    backgroundColor: c.background,
    borderLeftWidth: 2,
    borderLeftColor: c.easier,
  },
  source: {
    gap: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: c.tileEdge,
  },
  row: { flexDirection: "row", alignItems: "center", minHeight: 44, gap: 8 },
  title: { fontSize: 16, fontWeight: "700", color: c.easier },
  orange: { color: c.accentText },
  body: { flex: 1, fontSize: 15, lineHeight: 22, color: c.text },
  day: { gap: 4, padding: 10, borderRadius: 8, backgroundColor: c.panel },
  date: { fontSize: 14, fontWeight: "600", color: c.text },
  values: { fontSize: 14, fontVariant: ["tabular-nums"], color: c.text },
  note: { fontSize: 13, lineHeight: 19, color: c.muted },
});
