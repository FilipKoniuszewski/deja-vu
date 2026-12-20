import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { colors as c } from "../colors";
import { shiftDay } from "../health/dayNavigation";
import { historyDays } from "./match";

type Read<T> = (signal: AbortSignal) => Promise<T>;

// Keep results tied to their inputs even during the first render after a
// refresh, day change or cancellation.
export function useRead<T>(read: Read<T> | undefined) {
  const [result, setResult] = useState<{ read: Read<T>; value: T | null }>();
  useEffect(() => {
    if (!read) return;
    const controller = new AbortController();
    const finish = (value: T | null) => {
      if (!controller.signal.aborted) setResult({ read, value });
    };
    read(controller.signal).then(finish, () => finish(null));
    return () => controller.abort();
  }, [read]);
  return result && result.read === read ? result.value : undefined;
}

export function useTrainingIndex(days: { date: number }[]) {
  return useRead(
    useCallback(
      async (signal: AbortSignal) => {
        const { trainingIndex } = await import("../health/workouts");
        return trainingIndex(
          shiftDay(days[0].date, -historyDays),
          days[days.length - 1].date,
          signal,
        );
      },
      [days],
    ),
  );
}

export function Sheet({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={close}
    >
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <View style={[s.line, { paddingHorizontal: 22, paddingTop: 10 }]}>
          <Text
            style={{
              color: c.accentText,
              fontWeight: "700",
              fontSize: 12,
              letterSpacing: 1.6,
            }}
          >
            DÉJÀ VU
          </Text>
          <Pressable
            onPress={close}
            accessibilityRole="button"
            style={{
              minHeight: 44,
              justifyContent: "center",
              paddingHorizontal: 4,
            }}
          >
            <Text style={s.strong}>Done</Text>
          </Pressable>
        </View>
        <ScrollView
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingBottom: 60,
            gap: 16,
          }}
        >
          <Text
            accessibilityRole="header"
            style={{
              fontWeight: "800",
              fontSize: 28,
              color: c.text,
              letterSpacing: -0.8,
            }}
          >
            {title}
          </Text>
          {children}
        </ScrollView>
      </View>
    </Modal>
  );
}

export const date = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
export const s = StyleSheet.create({
  line: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    flexWrap: "wrap",
  },
  group: { gap: 10 },
  strong: {
    color: c.text,
    fontSize: 15,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  note: { color: c.muted, fontSize: 14, lineHeight: 20 },
  caption: { color: c.muted, fontSize: 13, lineHeight: 19 },
  link: { color: c.accentText, fontSize: 15, fontWeight: "600" },
  divider: {
    borderTopColor: c.tileEdge,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    gap: 8,
  },
  button: {
    backgroundColor: c.easier,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 50,
    paddingHorizontal: 12,
    gap: 6,
  },
  buttonText: {
    color: c.background,
    fontSize: 16,
    fontWeight: "700",
    flexShrink: 1,
  },
});
