import { shiftDay } from "../health/dayNavigation";
import { createContext, useContext, useState, type ReactNode } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Chevron } from "../Chevron";
import { colors as c } from "../colors";
import { familiarDay } from "./reportSections";
import { sourceLabel, sourceRows, type ReportSources } from "./reportSources";

export const OpenReportDay = createContext<
  ((date: number) => void) | undefined
>(undefined);

const dateLabel = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function ReportSourceLink({
  title,
  detail,
  sources,
  children,
}: {
  title: string;
  detail?: string;
  sources?: ReportSources;
  children: (indicator?: ReactNode) => ReactNode;
}) {
  const jump = useContext(OpenReportDay);
  const [open, setOpen] = useState(false);
  const day = title === "Something familiar" ? familiarDay(detail) : undefined;
  const groups =
    title === "Training" || title === "Recovery" ? sources?.[title] : undefined;
  if (!jump || (day === undefined && !groups?.length)) return <>{children()}</>;
  const recovery = title === "Recovery";
  function openDay(date: number) {
    setOpen(false);
    jump?.(date);
  }
  function link(date: number, caption: string) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={"Open " + dateLabel.format(date) + ", " + caption}
        onPress={() => openDay(date)}
        style={s.row}
      >
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={s.link}>{dateLabel.format(date)}</Text>
          <Text style={s.note}>{caption}</Text>
        </View>
        <Chevron direction="right" />
      </Pressable>
    );
  }
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityHint={
          day === undefined
            ? "Show the dates behind this section"
            : "Open this day in Daily"
        }
        onPress={() => (day === undefined ? setOpen(true) : openDay(day))}
        style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1 })}
      >
        {children(<Chevron direction="right" />)}
      </Pressable>
      {open && groups && (
        <Modal
          visible
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => setOpen(false)}
        >
          <View style={s.sheet}>
            <View style={s.top}>
              <Text style={s.title} accessibilityRole="header">
                {title} sources
              </Text>
              <Pressable
                accessibilityRole="button"
                style={s.done}
                onPress={() => setOpen(false)}
              >
                <Text style={s.link}>Done</Text>
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={s.list}>
              <Text style={s.note}>
                Dates from this report. Open a day to see its current readings,
                workouts and notes.
              </Text>
              {groups.map((group) => {
                const rows = sourceRows(group.days, group.horizon);
                const count = group.days.length;
                const rated = [
                  "training",
                  "ratedMatch",
                  "ratedOther",
                  "focus",
                  "other",
                  "contrast",
                ].includes(group.metric);
                const sequence =
                  group.metric === "consecutive" || group.metric === "isolated";
                const mornings = group.metric === "following";
                return (
                  <View style={{ gap: 10 }} key={sourceLabel(group)}>
                    <Text accessibilityRole="header" style={s.heading}>
                      {sourceLabel(group)}
                    </Text>
                    <Text style={s.note}>
                      {mornings
                        ? rows.length + " mornings"
                        : recovery
                          ? count + (count === 1 ? " pair" : " pairs")
                          : count +
                            (count === 1 ? " workout" : " workouts") +
                            " across " +
                            rows.length +
                            (rows.length === 1 ? " day" : " days")}
                    </Text>
                    {rows.map((r) => (
                      <View key={r.day} style={s.card}>
                        {link(
                          r.date,
                          mornings
                            ? "Morning check-in"
                            : recovery
                              ? group.metric === "load"
                                ? "Morning after the week"
                                : sequence
                                  ? "Workout day"
                                  : "Matched morning"
                              : r.count +
                                (rated ? " rated" : " recorded") +
                                (r.count === 1 ? " workout" : " workouts"),
                        )}
                        {(sequence ||
                          group.metric === "sequence" ||
                          group.metric === "otherSequence") &&
                          link(shiftDay(r.date, -1), "Previous day")}
                        {recovery &&
                          link(
                            r.next,
                            group.horizon
                              ? group.horizon + " days later"
                              : "Next morning",
                          )}
                      </View>
                    ))}
                  </View>
                );
              })}
            </ScrollView>
          </View>
        </Modal>
      )}
    </>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: c.background },
  top: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 14,
    gap: 12,
  },
  title: { flex: 1, fontSize: 22, fontWeight: "700", color: c.text },
  done: { minHeight: 44, justifyContent: "center", paddingHorizontal: 6 },
  link: { fontSize: 16, fontWeight: "600", color: c.easier },
  note: { fontSize: 14, lineHeight: 20, color: c.muted },
  list: { paddingHorizontal: 20, paddingBottom: 48, gap: 24 },
  heading: { fontSize: 17, fontWeight: "600", color: c.text },
  card: { backgroundColor: c.panel, borderRadius: 14 },
  row: { flexDirection: "row", alignItems: "center", padding: 14, gap: 10 },
});
