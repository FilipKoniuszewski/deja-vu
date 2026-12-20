import { Skeleton } from "../Skeleton";
import { useEffect, useState } from "react";
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { colors as c } from "../colors";
import type { Session } from "./workouts";
import { clock, workoutDuration } from "./formatWorkout";
import { ZoneDistribution, zoneColors } from "./ZoneDistribution";
import { isBoundaries, type Boundaries } from "./zones";
import { readZones, saveZones } from "./zoneStore";

type Series = Awaited<ReturnType<Session["readHeartSeries"]>>;
const date = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function WorkoutHeart({ session }: { session: Session }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <HeartButton session={session} onPress={() => setOpen(true)} />
      {open && <Details session={session} close={() => setOpen(false)} />}
    </>
  );
}

type Workout = Pick<
  Session,
  "activity" | "start" | "seconds" | "averageHR" | "maximumHR"
>;

/** Workout heart rate summary that opens the zone sheet. */
export function HeartButton({
  session,
  onPress,
}: {
  session: Pick<Session, "averageHR" | "maximumHR">;
  onPress: () => void;
}) {
  const summary = [
    session.averageHR && session.averageHR + " avg",
    session.maximumHR && session.maximumHR + " max",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={s.trigger}>
      <Image
        accessible={false}
        style={s.icon}
        source={require("../../assets/icons/heart.png")}
      />
      <Text style={[s.text, { flex: 1 }]}>
        {summary ? summary + " bpm" : "Workout HR"}
      </Text>
      <Text style={s.link}>Zones</Text>
    </Pressable>
  );
}

function Details({ session, close }: { session: Session; close: () => void }) {
  const heart = useHeartZones(session);
  return (
    <Modal visible presentationStyle="pageSheet" onRequestClose={close}>
      <ScrollView
        style={s.screen}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
      >
        <HeartDetails session={session} {...heart} onClose={close} />
      </ScrollView>
    </Modal>
  );
}

/** Linked heart rate samples, the sport's zones and the zone editor state. */
export function useHeartZones(session: Session) {
  const [series, setSeries] = useState<Series | null>(null);
  const [failed, setFailed] = useState(false);
  const [zones, setZones] = useState<Boundaries | null>();
  const [storeError, setStoreError] = useState(false);
  const [attempt, retry] = useState(0);
  const [draft, setDraft] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState(false);
  useEffect(() => {
    let active = true;
    setFailed(false);
    setStoreError(false);
    session
      .readHeartSeries()
      .then((result) => {
        if (active) setSeries(result);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    readZones(session.sport)
      .then((result) => {
        if (active) setZones(result);
      })
      .catch(() => {
        if (active) setStoreError(true);
      });
    return () => {
      active = false;
    };
  }, [session, attempt]);
  const values = draft?.map(Number);
  async function save() {
    if (!isBoundaries(values) || busy) return;
    setBusy(true);
    setSaveError(false);
    try {
      await saveZones(session.sport, values);
      setZones(values);
      setDraft(null);
    } catch {
      setSaveError(true);
    } finally {
      setBusy(false);
    }
  }
  return {
    series,
    failed,
    zones,
    storeError,
    draft,
    busy,
    saveError,
    onRetry: () => retry(attempt + 1),
    onDraft: setDraft,
    onSave: save,
    onCancel: () => {
      setSaveError(false);
      setDraft(null);
    },
  };
}

/** Workout heart rate sheet: average and maximum, zones and the zone editor. */
export function HeartDetails({
  session,
  series,
  failed,
  zones,
  storeError,
  draft,
  busy,
  saveError,
  onClose,
  onRetry,
  onDraft,
  onSave,
  onCancel,
}: Omit<ZoneProps, "session"> & {
  session: Workout;
  onClose: () => void;
}) {
  const metrics = [
    ["AVERAGE", session.averageHR ?? series?.average],
    ["MAXIMUM", session.maximumHR ?? series?.maximum],
  ] as const;
  return (
    <View style={s.body}>
      <View style={s.row}>
        <Text style={s.title}>{session.activity}</Text>
        <Pressable
          disabled={busy}
          accessibilityRole="button"
          hitSlop={12}
          onPress={onClose}
        >
          <Text style={s.link}>Done</Text>
        </Pressable>
      </View>
      <Text style={s.note}>
        {date.format(session.start)} · {clock.format(session.start)} ·{" "}
        {workoutDuration(session.seconds)}
      </Text>
      <View style={s.row}>
        {metrics.map(([label, value]) => (
          <View key={label} style={s.metric}>
            <Text style={s.tag}>{label}</Text>
            <Text style={s.number}>
              {value ?? "—"} <Text style={s.note}>bpm</Text>
            </Text>
          </View>
        ))}
      </View>
      <ZoneSection
        {...{ session, series, failed, zones, storeError, draft, busy }}
        {...{ saveError, onRetry, onDraft, onSave, onCancel }}
      />
    </View>
  );
}

type Zoned = Pick<Session, "activity" | "seconds">;
type ZoneProps = {
  session: Zoned;
  /** `null` while linked samples load. */
  series: Series | null;
  failed: boolean;
  /** `undefined` while loading, `null` when no zones are set for the sport. */
  zones: Boundaries | null | undefined;
  storeError: boolean;
  /** Lower bounds of Z2–Z5 while editing, otherwise `null`. */
  draft: string[] | null;
  busy: boolean;
  saveError: boolean;
  onRetry: () => void;
  onDraft: (draft: string[]) => void;
  onSave: () => void;
  onCancel: () => void;
};

/** Heading, time in zones and the zone editor. Children of a gapped column. */
export function ZoneSection({
  session,
  series,
  failed,
  zones,
  storeError,
  draft,
  busy,
  saveError,
  onRetry,
  onDraft,
  onSave,
  onCancel,
}: ZoneProps) {
  const values = draft?.map(Number);
  const coverage =
    series?.intervals.reduce((sum, i) => sum + i.milliseconds, 0) ?? 0;
  return (
    <>
      <View style={s.row}>
        <Text accessibilityRole="header" style={s.heading}>
          Heart rate zones
        </Text>
        {zones && !draft && (
          <Pressable
            accessibilityRole="button"
            hitSlop={12}
            onPress={() => onDraft(zones.map(String))}
          >
            <Text style={s.link}>Edit</Text>
          </Pressable>
        )}
      </View>
      {draft ? (
        <>
          <Text style={s.note}>
            Enter the first bpm of each zone for{" "}
            {session.activity.toLowerCase()}. Z1 includes everything below Z2.
            Changes apply to past and future workouts of this type.
          </Text>
          {draft.map((v, i) => (
            <View key={i} style={s.row}>
              <Text style={[s.text, { color: zoneColors[i + 1] }]}>
                Z{i + 2}
              </Text>
              <TextInput
                value={v}
                editable={!busy}
                accessibilityLabel={"Zone " + (i + 2) + " lower limit in bpm"}
                style={s.input}
                placeholder="bpm"
                placeholderTextColor={c.steel}
                inputMode="numeric"
                maxLength={3}
                onChangeText={(text) => {
                  if (/^\d*$/.test(text))
                    onDraft(draft.map((old, j) => (j === i ? text : old)));
                }}
              />
            </View>
          ))}
          {!isBoundaries(values) && (
            <Text style={s.note}>
              Use four increasing whole numbers above 1.
            </Text>
          )}
          {saveError && (
            <Text style={s.note}>
              Couldn’t save. Unlock your iPhone and retry.
            </Text>
          )}
          <Pressable
            accessibilityRole="button"
            disabled={!isBoundaries(values) || busy}
            style={[
              s.button,
              (!isBoundaries(values) || busy) && { opacity: 0.45 },
            ]}
            onPress={onSave}
          >
            <Text style={s.text}>{busy ? "Saving…" : "Save zones"}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            style={s.cancel}
            disabled={busy}
            onPress={onCancel}
          >
            <Text style={s.link}>Cancel</Text>
          </Pressable>
        </>
      ) : (
        <>
          {(failed || storeError) && (
            <Pressable
              accessibilityRole="button"
              style={s.button}
              onPress={onRetry}
            >
              <Text style={s.text}>
                Couldn’t load {storeError ? "zone settings" : "heart samples"}.
                Tap to retry.
              </Text>
            </Pressable>
          )}
          {!failed && (
            <Skeleton
              variant="zones"
              label="Loading heart rate zones"
              loading={!series || (zones === undefined && !storeError)}
            >
              {!series ? null : !coverage ? (
                <Text style={s.note}>
                  Not enough linked heart rate samples. Check Heart Rate access
                  in Apple Health and the workout source.
                </Text>
              ) : (
                <>
                  {zones && (
                    <ZoneDistribution
                      seconds={session.seconds}
                      policy={series.policy}
                      intervals={series.intervals}
                      zones={zones}
                      coverage={coverage}
                    />
                  )}
                  <Text style={s.note}>
                    {workoutDuration(Math.round(coverage / 1000))} covered ·
                    Excludes recorded pauses and gaps over {series.policy.gap}{" "}
                    s.
                  </Text>
                </>
              )}
            </Skeleton>
          )}
          {zones === null && (
            <Pressable
              accessibilityRole="button"
              style={s.button}
              onPress={() => onDraft(["", "", "", ""])}
            >
              <Text style={s.text}>
                Set {session.activity.toLowerCase()} zones
              </Text>
            </Pressable>
          )}
        </>
      )}
    </>
  );
}

const s = StyleSheet.create({
  trigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
  },
  icon: { width: 16, height: 16, tintColor: c.accentText },
  screen: { backgroundColor: c.background },
  body: { padding: 22, gap: 16, paddingBottom: 54 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  title: { fontSize: 25, fontWeight: "700", color: c.text, flexShrink: 1 },
  text: {
    fontSize: 14,
    fontWeight: "600",
    color: c.text,
    fontVariant: ["tabular-nums"],
  },
  link: { fontSize: 15, fontWeight: "600", color: c.accentText },
  note: { color: c.muted, fontSize: 13, lineHeight: 19 },
  tag: { color: c.muted, fontSize: 11, fontWeight: "700", letterSpacing: 1 },
  heading: { fontSize: 18, fontWeight: "700", color: c.text },
  metric: {
    flex: 1,
    backgroundColor: c.panel,
    borderRadius: 16,
    padding: 16,
    gap: 8,
    marginVertical: 6,
  },
  number: { color: c.text, fontSize: 26, fontWeight: "700" },
  button: {
    backgroundColor: c.secondaryAction,
    padding: 15,
    borderRadius: 14,
    alignItems: "center",
  },
  cancel: { alignItems: "center", padding: 10 },
  input: {
    backgroundColor: c.panel,
    borderRadius: 12,
    color: c.text,
    fontSize: 18,
    padding: 12,
    width: 110,
    textAlign: "center",
  },
});
