import { Chevron } from "../Chevron";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { calendarDays, monthStart, shiftDay } from "./dayNavigation";
import { colors as c } from "../colors";
const monthName = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
});
const full = new Intl.DateTimeFormat("en-GB", { dateStyle: "full" });

function Arrow({
  label,
  disabled,
  onPress,
  back = false,
  compact = false,
}: {
  label: string;
  disabled?: boolean;
  onPress: () => void;
  back?: boolean;
  compact?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      hitSlop={compact ? { top: 8, bottom: 8, left: 10, right: 10 } : undefined}
      style={[
        compact ? s.compactArrow : s.arrow,
        disabled && { opacity: 0.23 },
      ]}
    >
      <Chevron direction={back ? "left" : "right"} color={c.accentText} />
    </Pressable>
  );
}

/** Moves the visible week back or forward, keeping the same weekday selected. */
export function WeekArrow({
  back = false,
  end,
  current,
  busy,
  onJump,
}: {
  back?: boolean;
  end: number;
  current: number;
  busy: boolean;
  onJump: (end: number, day: number) => void;
}) {
  const today = new Date().setHours(0, 0, 0, 0);
  return back ? (
    <Arrow
      back
      compact
      label="Previous week"
      disabled={busy}
      onPress={() => onJump(shiftDay(end, -7), shiftDay(current, -7))}
    />
  ) : (
    <Arrow
      compact
      label="Next week"
      disabled={busy || end >= today}
      onPress={() =>
        onJump(
          Math.min(today, shiftDay(end, 7)),
          Math.min(today, shiftDay(current, 7)),
        )
      }
    />
  );
}

/** Month calendar in a page sheet. `month` is null while closed. */
export function DayCalendar({
  month,
  current,
  onMonth,
  onJump,
}: {
  month: number | null;
  current: number;
  onMonth: (month: number | null) => void;
  onJump: (end: number, day: number) => void;
}) {
  const today = new Date().setHours(0, 0, 0, 0);
  const show = onMonth;
  const cells = month === null ? [] : calendarDays(month);
  function jump(target: number, selected = target) {
    show(null);
    onJump(target, selected);
  }
  return (
    <>
      {month !== null && (
        <Modal
          visible
          presentationStyle="pageSheet"
          animationType="slide"
          onRequestClose={() => show(null)}
        >
          <ScrollView style={s.sheet} contentContainerStyle={s.content}>
            <View style={s.line}>
              <Text style={s.title}>Choose a day</Text>
              <Pressable
                accessibilityRole="button"
                style={s.action}
                onPress={() => show(null)}
              >
                <Text style={s.link}>Cancel</Text>
              </Pressable>
            </View>
            <View style={s.line}>
              <Arrow
                back
                label="Previous month"
                onPress={() => show(monthStart(month, -1))}
              />
              <Text style={s.title}>{monthName.format(month)}</Text>
              <Arrow
                label="Next month"
                disabled={month >= monthStart(today)}
                onPress={() => show(monthStart(month, 1))}
              />
            </View>
            <View style={s.line}>
              {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
                <Text key={d} style={s.dayName}>
                  {d}
                </Text>
              ))}
            </View>
            {Array.from({ length: 6 }, (_, i) => (
              <View key={i} style={s.line}>
                {cells.slice(i * 7, i * 7 + 7).map((d) =>
                  monthStart(d) !== month ? (
                    <View key={d} style={s.cell} />
                  ) : (
                    <Pressable
                      key={d}
                      accessibilityRole="button"
                      accessibilityLabel={full.format(d)}
                      accessibilityState={{
                        selected: d === current,
                        disabled: d > today,
                      }}
                      disabled={d > today}
                      style={[s.cell, d === current && s.selected]}
                      onPress={() =>
                        jump(
                          Math.min(
                            today,
                            shiftDay(d, 6 - ((new Date(d).getDay() + 6) % 7)),
                          ),
                          d,
                        )
                      }
                    >
                      <Text
                        style={[
                          s.text,
                          d === today && s.link,
                          d === current && { color: c.background },
                          d > today && { opacity: 0.25 },
                        ]}
                      >
                        {new Date(d).getDate()}
                      </Text>
                    </Pressable>
                  ),
                )}
              </View>
            ))}
            <View style={s.line}>
              <Pressable
                accessibilityRole="button"
                style={s.action}
                onPress={() => show(monthStart(month, -12))}
              >
                <Text style={s.link}>−1 year</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={s.action}
                onPress={() => jump(today)}
              >
                <Text style={s.link}>Today</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={s.action}
                disabled={monthStart(month, 12) > monthStart(today)}
                onPress={() => show(monthStart(month, 12))}
              >
                <Text
                  style={[
                    s.link,
                    monthStart(month, 12) > monthStart(today) && {
                      opacity: 0.25,
                    },
                  ]}
                >
                  +1 year
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </Modal>
      )}
    </>
  );
}
const s = StyleSheet.create({
  line: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  compactArrow: {
    width: 22,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  arrow: {
    width: 44,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  action: { minHeight: 44, justifyContent: "center" },
  text: { fontSize: 15, fontWeight: "600", color: c.text, textAlign: "center" },
  sheet: { backgroundColor: c.background },
  content: { padding: 18, gap: 9 },
  title: { fontSize: 20, fontWeight: "700", color: c.text },
  link: { fontSize: 15, fontWeight: "600", color: c.accentText },
  dayName: { flex: 1, textAlign: "center", color: c.muted },
  cell: { flex: 1, minHeight: 44, borderRadius: 14, justifyContent: "center" },
  selected: { backgroundColor: c.accent },
});
