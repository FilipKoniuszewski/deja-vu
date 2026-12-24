import { releaseLabel } from "./releaseLabel";
import { ReportCoverage } from "./ReportCoverage";
import { ReportHistory } from "../history/ReportHistory";
import { useState } from "react";
import {
  Image,
  Modal,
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
import { useReducedMotion } from "../useReducedMotion";
import { DataSources, type SourceDay } from "./DataSources";

type Props = { day?: SourceDay; address?: string };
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

export function SettingsButton(props: Props) {
  const [open, setOpen] = useState(false);
  const reduced = useReducedMotion();
  const close = () => setOpen(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Settings"
        style={({ pressed }) => [s.gear, pressed && s.pressed]}
        onPress={() => setOpen(true)}
      >
        <Image
          accessible={false}
          style={{ width: 26, height: 26 }}
          source={require("../../assets/icons/settings.png")}
        />
      </Pressable>
      {open && (
        <Modal
          visible
          presentationStyle="pageSheet"
          animationType={reduced ? "none" : "slide"}
          onRequestClose={close}
          allowSwipeDismissal
        >
          <Settings {...props} close={close} />
        </Modal>
      )}
    </>
  );
}

export function Settings({
  day,
  address,
  close,
}: Props & { close: () => void }) {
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
  return (
    <View
      style={s.sheet}
      accessibilityViewIsModal
      onAccessibilityEscape={() => (page ? setPage(undefined) : close())}
    >
      <View style={s.nav}>
        {page && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to settings"
            onPress={() => setPage(undefined)}
            style={s.back}
          >
            <Chevron direction="left" color={c.easier} />
            <Text style={s.link}>Settings</Text>
          </Pressable>
        )}
        <Pressable accessibilityRole="button" onPress={close} style={s.done}>
          <Text style={[s.link, { color: c.accentText, fontWeight: "700" }]}>
            Done
          </Text>
        </Pressable>
      </View>
      <ScrollView
        key={page ?? "home"}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={s.content}
      >
        <Text accessibilityRole="header" style={s.title}>
          {page ?? "Settings"}
        </Text>
        {!page ? (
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
        ) : page === "Report coverage" ? (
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
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: c.background },
  gear: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    marginRight: -8,
  },
  pressed: { opacity: 0.65 },
  nav: {
    flexDirection: "row",
    alignItems: "center",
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
  done: {
    marginLeft: "auto",
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 4,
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
