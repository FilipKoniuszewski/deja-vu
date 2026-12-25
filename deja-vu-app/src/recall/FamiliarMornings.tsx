import { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { colors as c } from "../colors";
import { fields } from "../checkin/morning";
import { pageAtOffset } from "../health/dayNavigation";
import { clock, workoutDuration } from "../health/formatWorkout";
import { morningDate, type Match } from "./morningDifferences";
import { memories, type MemoryInputs } from "./memories";
import { averageZoneLabel, band, type SessionOutcome } from "./trainingSummary";

type Memory = ReturnType<typeof memories<SessionOutcome>>[number];
const signed = (n: number) => (n > 0 ? "+" : "") + n;

function Session({
  session,
  full = false,
}: {
  session: SessionOutcome;
  full?: boolean;
}) {
  const intensity = band(session.mean);
  return (
    <View style={s.session}>
      <Text style={s.workout}>
        {full && clock.format(session.start) + " · "}
        {session.activity} ·{" "}
        {workoutDuration(
          session.seconds ?? Math.round((session.end - session.start) / 1000),
        )}
        {intensity !== "Unclassified" &&
          " · " +
            (session.estimated ? "Est. " : "") +
            averageZoneLabel(intensity)}
      </Text>
      {session.rating && (
        <Text style={s.body}>
          {session.rating.difficulty} · {session.rating.satisfaction}
        </Text>
      )}
      {!!session.note && (
        <Text numberOfLines={full ? undefined : 3} style={s.quote}>
          {session.note}
        </Text>
      )}
    </View>
  );
}

function Card({ item }: { item: Memory }) {
  const { match, morning, note, featured, workouts, energy, hrv } = item;
  const changes = [
    hrv !== null ? "HRV " + signed(hrv) + " ms" : null,
    energy !== null ? "Energy " + signed(energy) : null,
  ].filter(Boolean);
  return (
    <View style={s.card}>
      <Text style={s.title}>{morningDate.format(match.date)}</Text>
      <Text style={s.note}>
        Sleep {workoutDuration(match.minutes * 60)} · HRV {match.hrv} ms
      </Text>
      {morning && (
        <Text style={s.blue}>
          Energy {morning.energy}/5 · Soreness {morning.soreness}/5
        </Text>
      )}
      {!!note && (
        <Text style={s.quote} numberOfLines={3}>
          {note}
        </Text>
      )}
      {featured && <Session session={featured} />}
      {workouts.length > 1 && (
        <Text style={s.note}>
          + {workouts.length - 1} more{" "}
          {workouts.length === 2 ? "workout" : "workouts"}
        </Text>
      )}
      {!!changes.length && (
        <Text style={s.note}>Next morning · {changes.join(" · ")}</Text>
      )}
    </View>
  );
}

export function FamiliarMornings({
  renderDay,
  ...input
}: MemoryInputs & { renderDay: (match: Match) => React.ReactNode }) {
  const items = memories(input);
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const pager = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const current = items[index];
  if (!current) return null;
  function select(i: number) {
    if (i !== index) setExpanded(false);
    setIndex(i);
  }
  function jump(i: number) {
    pager.current?.scrollTo({ x: i * width, animated: false });
    select(i);
  }
  return (
    <View style={s.wrap}>
      <View style={s.line}>
        <Text accessibilityRole="header" style={[s.title, { flexShrink: 1 }]}>
          Something familiar
        </Text>
        {items.length > 1 && (
          <Text style={s.note}>
            {index + 1} / {items.length}
          </Text>
        )}
      </View>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (
          <ScrollView
            key={width}
            ref={pager}
            horizontal
            pagingEnabled
            directionalLockEnabled
            showsHorizontalScrollIndicator={false}
            contentOffset={{ x: index * width, y: 0 }}
            onMomentumScrollEnd={(e) =>
              select(
                pageAtOffset(
                  e.nativeEvent.contentOffset.x,
                  width,
                  items.length,
                ),
              )
            }
          >
            {items.map((item, i) => (
              <View
                key={item.match.date}
                style={{ width }}
                accessibilityElementsHidden={index !== i}
              >
                <Card item={item} />
              </View>
            ))}
          </ScrollView>
        )}
      </View>
      {items.length > 1 && (
        <View style={[s.line, { justifyContent: "center" }]}>
          {items.map((item, i) => (
            <Pressable
              key={item.match.date}
              accessibilityRole="button"
              accessibilityState={{ selected: i === index }}
              accessibilityLabel={morningDate.format(item.match.date)}
              onPress={() => jump(i)}
              style={s.dotButton}
            >
              <View
                style={[
                  s.dot,
                  i === index && { backgroundColor: c.accentText },
                ]}
              />
            </Pressable>
          ))}
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
        style={[s.line, { minHeight: 44 }]}
      >
        <Text style={s.blue}>{expanded ? "Hide day" : "View day"}</Text>
      </Pressable>
      {expanded && (
        <View style={{ gap: 9 }}>
          <Text style={s.title}>{morningDate.format(current.match.date)}</Text>
          {current.morning && (
            <Text style={s.blue}>
              {fields
                .map(
                  ([key, label]) => label + " " + current.morning![key] + "/5",
                )
                .join(" · ")}
            </Text>
          )}
          {!!current.note && <Text style={s.quote}>{current.note}</Text>}
          {current.workouts
            .filter((w) => w.rating || w.note)
            .map((w) => (
              <Session key={w.id} session={w} full />
            ))}
          {renderDay(current.match)}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: {
    borderTopColor: c.tileEdge,
    borderTopWidth: 1,
    paddingTop: 14,
    gap: 6,
  },
  line: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 4,
  },
  card: {
    flexGrow: 1,
    padding: 14,
    borderRadius: 12,
    backgroundColor: c.background,
    gap: 7,
  },
  title: { fontSize: 16, fontWeight: "700", color: c.text },
  body: { fontSize: 14, lineHeight: 20, color: c.text },
  note: { fontSize: 13, lineHeight: 19, color: c.muted },
  blue: { fontSize: 14, lineHeight: 20, fontWeight: "600", color: c.easier },
  session: {
    gap: 4,
    paddingLeft: 10,
    borderLeftWidth: 2,
    borderLeftColor: c.accent,
  },
  workout: { fontSize: 14, fontWeight: "600", color: c.accentText },
  quote: { fontSize: 15, lineHeight: 21, fontStyle: "italic", color: c.text },
  dotButton: {
    width: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: c.steel },
});
