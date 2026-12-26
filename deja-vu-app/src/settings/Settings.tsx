import { releaseLabel } from "./releaseLabel";
import { ReportCoverage } from "./ReportCoverage";
import { ReportHistory } from "../history/ReportHistory";
import {
  type ComponentRef,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AccessibilityInfo,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { colors as c } from "../colors";
import { Chevron } from "../Chevron";
import { isRailway } from "../pairing/origin";
import { MacConnection } from "../pairing/MacConnection";
import { Stack } from "../navigation/Stack";
import { DataSources, type SourceDay } from "./DataSources";

type Page =
  | "Data sources"
  | "Mac connection"
  | "Railway connection"
  | "Report history"
  | "Report coverage";
const date = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

/**
 * Settings pushed over Daily or Trends. Sections push over Settings in turn,
 * and each screen goes back from its top-left button or the left edge.
 */
export function Settings({
  day,
  address,
  back,
  close,
}: {
  day?: SourceDay;
  address?: string;
  /** The screen below Settings, named on its back button. */
  back: string;
  close: () => void;
}) {
  const [page, setPage] = useState<Page>();
  const stamp = day ? date.format(day.date) : undefined;
  function row(title: Page, subtitle: string) {
    const health = title === "Data sources";
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityHint={subtitle}
        onPress={() => setPage(title)}
        style={({ pressed }) => [s.row, pressed && s.pressed]}
      >
        <View
          style={[
            s.badge,
            {
              backgroundColor: health ? c.accentText + "24" : c.secondaryAction,
            },
          ]}
        >
          {title === "Report coverage" ? (
            <Text style={{ fontSize: 22, color: c.easier }}>≡</Text>
          ) : title === "Report history" ? (
            <Text style={{ fontSize: 24, color: c.easier }}>↺</Text>
          ) : (
            <Image
              accessible={false}
              style={{
                width: 22,
                height: 22,
                tintColor: health ? c.accentText : c.easier,
              }}
              source={
                health
                  ? require("../../assets/icons/heart.png")
                  : require("../../assets/icons/mac.png")
              }
            />
          )}
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={s.label}>{title}</Text>
          <Text style={s.hint}>{subtitle}</Text>
        </View>
        <Chevron direction="right" />
      </Pressable>
    );
  }
  const home = (
    <>
      <View style={s.group}>
        <Text style={s.caption}>APPLE HEALTH</Text>
        {row("Data sources", stamp ?? "Devices and readings")}
      </View>
      <View style={s.group}>
        <Text style={s.caption}>DAILY</Text>
        {row("Report history", "Local and AI reports")}
        {row("Report coverage", "Check-ins, ratings and comparisons")}
      </View>
      {address && (
        <View style={s.group}>
          <Text style={s.caption}>CONNECTIONS</Text>
          {row(
            isRailway(address) ? "Railway connection" : "Mac connection",
            "Pairing and AI privacy",
          )}
        </View>
      )}
      <Text style={s.release}>{releaseLabel}</Text>
    </>
  );
  function section(page: Page) {
    return page === "Report coverage" ? (
      <ReportCoverage />
    ) : page === "Report history" ? (
      <ReportHistory />
    ) : page === "Data sources" ? (
      <View style={s.group}>
        {stamp && <Text style={s.caption}>{stamp}</Text>}
        <DataSources day={day} />
      </View>
    ) : (
      address && <MacConnection key={address} address={address} />
    );
  }
  const toHome = () => setPage(undefined);
  return (
    <Stack
      onBack={toHome}
      base={
        <Screen
          title="Settings"
          scrollsToTop={!page}
          back={{ label: back, hint: "Back to " + back, onPress: close }}
        >
          {home}
        </Screen>
      }
      top={
        page && (
          <Screen
            title={page}
            back={{
              label: "Settings",
              hint: "Back to settings",
              onPress: toHome,
            }}
          >
            {section(page)}
          </Screen>
        )
      }
    />
  );
}

/**
 * A Settings screen: navigation bar, large title and scrolling content. The
 * accessibility escape gesture goes back like the back button.
 */
function Screen({
  title,
  scrollsToTop = true,
  back,
  children,
}: {
  title: string;
  scrollsToTop?: boolean;
  back: { label: string; hint: string; onPress: () => void };
  children: ReactNode;
}) {
  // A pushed screen moves VoiceOver to its title, as a navigation push does.
  const heading = useRef<ComponentRef<typeof Text>>(null);
  useEffect(() => {
    if (heading.current)
      AccessibilityInfo.sendAccessibilityEvent?.(heading.current, "focus");
  }, []);
  return (
    <View
      style={s.screen}
      accessibilityViewIsModal
      onAccessibilityEscape={back.onPress}
    >
      <View style={s.nav}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={back.hint}
          onPress={back.onPress}
          style={({ pressed }) => [s.back, pressed && s.pressed]}
        >
          <Chevron direction="left" color={c.easier} />
          <Text style={s.link}>{back.label}</Text>
        </Pressable>
      </View>
      <ScrollView
        scrollsToTop={scrollsToTop}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={s.content}
      >
        <Text ref={heading} accessibilityRole="header" style={s.title}>
          {title}
        </Text>
        {children}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.background },
  pressed: { opacity: 0.65 },
  nav: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 54,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  back: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 44,
    marginLeft: -6,
    flexShrink: 1,
  },
  link: { fontSize: 17, fontWeight: "600", color: c.easier, flexShrink: 1 },
  content: { paddingHorizontal: 22, paddingTop: 8, paddingBottom: 52, gap: 26 },
  title: { fontSize: 32, fontWeight: "800", letterSpacing: -1, color: c.text },
  group: { gap: 10 },
  release: { fontSize: 13, textAlign: "center", color: c.muted },
  caption: {
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 1.3,
    color: c.muted,
    marginLeft: 4,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: c.panel,
    borderRadius: 18,
    padding: 16,
  },
  badge: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { fontSize: 17, fontWeight: "600", color: c.text },
  hint: { fontSize: 14, color: c.muted },
});
