import { trendText, type Trends } from "./reportTrends";
import { auditLines } from "./reportAudit";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  AccessibilityInfo,
  Alert,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useReportMotion } from "../recall/ReportControls";
import { colors as c } from "../colors";
import { Skeleton } from "../Skeleton";
import { Chevron } from "../Chevron";
import {
  historyStore,
  historyChanged,
  historyRevision,
  subscribeHistory,
  deleteReports,
} from "./device";
import type { SavedReport, Vote } from "./store";
import type { MemoryCheck } from "../sync/memoryCheck";

function Action({
  title,
  onPress,
  danger,
  active,
}: {
  title: string;
  onPress: () => void;
  danger?: boolean;
  active?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [s.action, active && s.active, pressed && s.dim]}
    >
      <Text style={[s.link, danger && s.danger]}>{title}</Text>
    </Pressable>
  );
}

function VoteIcon({ value }: { value: Vote }) {
  if (value !== "Dismiss")
    return (
      <Image
        accessible={false}
        source={require("../../assets/icons/thumb.png")}
        style={[s.thumb, value === "Not useful" && s.down]}
      />
    );
  return (
    <View accessible={false}>
      <View style={s.cross} />
      <View
        style={[
          s.cross,
          { position: "absolute", transform: [{ rotate: "-45deg" }] },
        ]}
      />
    </View>
  );
}

function VoteRow({
  vote,
  choose,
}: {
  vote: Vote | null;
  choose: (value: Vote) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (vote === "Dismiss") return null;
  if (vote)
    return (
      <Text accessibilityLiveRegion="polite" style={s.voteLabel}>
        {vote === "Useful" ? "Saved to Useful" : "Marked not useful"}
      </Text>
    );
  async function submit(value: Vote) {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await choose(value);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={{ gap: 3 }}>
      <View style={s.voteRow}>
        <Text style={s.voteLabel}>Was this useful?</Text>
        <View style={s.icons}>
          {(["Useful", "Not useful", "Dismiss"] as const).map((value) => (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityLabel={value}
              accessibilityHint={
                value === "Dismiss"
                  ? "Hide without rating this report"
                  : undefined
              }
              disabled={busy}
              onPress={() => void submit(value)}
              style={({ pressed }) => [
                s.voteButton,
                (pressed || busy) && s.dim,
              ]}
            >
              <VoteIcon value={value} />
            </Pressable>
          ))}
        </View>
      </View>
      {failed && (
        <Text accessibilityRole="alert" style={s.danger}>
          Couldn’t save feedback. Try again.
        </Text>
      )}
    </View>
  );
}

function useRevision() {
  return useSyncExternalStore(subscribeHistory, historyRevision);
}
async function rate(id: string, value: Vote) {
  await (await historyStore()).rate(id, value);
  historyChanged();
}

/** Asks once below today's report. A vote is final, so a short thank-you replaces the question and then leaves. */
export function QuickVote({
  vote,
  choose,
}: {
  vote: Vote | null;
  choose: (value: Vote) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [thanked, setThanked] = useState(false);
  const animate = useRef(() => {});
  animate.current = useReportMotion();
  useEffect(() => {
    if (!thanked) return;
    AccessibilityInfo.announceForAccessibility("Thanks, noted");
    const timer = setTimeout(() => {
      animate.current();
      setThanked(false);
    }, 2200);
    return () => clearTimeout(timer);
  }, [thanked]);
  async function submit(value: Vote) {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await choose(value);
      // A dismissal is not feedback, so the row leaves without a thank-you.
      if (value === "Dismiss") animate.current();
      else setThanked(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  if (vote && !busy && !thanked) return null;
  return (
    <View>
      <View style={s.quick}>
        <Text style={s.voteLabel}>
          {thanked ? "Thanks, noted" : "Was this useful?"}
        </Text>
        {!thanked &&
          (["Useful", "Not useful", "Dismiss"] as const).map((value) => (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityLabel={value}
              accessibilityHint={
                value === "Dismiss"
                  ? "Hide without rating this report"
                  : undefined
              }
              disabled={busy}
              onPress={() => void submit(value)}
              style={({ pressed }) => [
                s.voteButton,
                (pressed || busy) && s.dim,
              ]}
            >
              <VoteIcon value={value} />
            </Pressable>
          ))}
      </View>
      {failed && (
        <Text
          accessibilityRole="alert"
          style={[s.danger, { textAlign: "center" }]}
        >
          Couldn’t save feedback. Try again.
        </Text>
      )}
    </View>
  );
}

export function DailyVote({ id }: { id: string }) {
  const rev = useRevision();
  const [vote, setVote] = useState<Vote | null>();
  useEffect(() => {
    let current = true;
    historyStore()
      .then((db) => db.choice(id))
      .then((value) => {
        if (current) setVote(value);
      })
      .catch(() => {
        if (current) setVote(undefined);
      });
    return () => {
      current = false;
    };
  }, [id, rev]);
  if (vote === undefined) return null;
  return <QuickVote vote={vote} choose={(value) => rate(id, value)} />;
}

type Props = {
  trends?: Trends;
  reports: SavedReport[];
  useful: boolean;
  filter: (useful: boolean) => void;
  choose: (id: string, vote: Vote) => Promise<void>;
  remove: (id?: string) => void;
  more?: () => void;
};
const format = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const time = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
});
const verdicts = {
  match: "Match",
  conflict: "Conflict",
  other: "Other",
} as const;
const skipped = {
  late: "The note was saved after noon, so earlier notes weren’t searched.",
  "not indexed":
    "The note wasn’t indexed yet, so earlier notes weren’t searched.",
  "no earlier notes": "No earlier notes were indexed.",
  "no candidates": "The search returned no earlier notes.",
  failed: "The search didn’t finish.",
} as const;

/** What the note search and its verifier said for this version. */
function MemoryCheckView({ check }: { check: MemoryCheck }) {
  return (
    <View style={{ gap: 8 }}>
      <Text accessibilityRole="header" style={s.subtitle}>
        Memory check
      </Text>
      {check.outcome === "verified" ? (
        check.candidates.map((note, i) => (
          <View key={note.day + i} style={{ gap: 2 }}>
            <Text style={s.label}>
              {[
                format.format(new Date(note.day + "T12:00:00Z")),
                note.verdict && verdicts[note.verdict],
                note.score !== undefined &&
                  "similarity " + note.score.toFixed(2),
              ]
                .filter(Boolean)
                .join(" · ")}
            </Text>
            {!!note.reason && <Text style={s.hint}>{note.reason}</Text>}
          </View>
        ))
      ) : (
        <Text style={s.hint}>{skipped[check.outcome]}</Text>
      )}
    </View>
  );
}

export function HistoryView({
  trends,
  reports,
  useful,
  filter,
  choose,
  remove,
  more,
}: Props) {
  const [open, setOpen] = useState<string>();
  return (
    <View style={{ gap: 14 }}>
      <Text style={s.hint}>
        Saved on this iPhone. Reports can include details from your notes.
        Editing or deleting a note leaves saved reports unchanged.
      </Text>
      <View style={s.row}>
        <Action
          title="All reports"
          active={!useful}
          onPress={() => filter(false)}
        />
        <Action title="Useful" active={useful} onPress={() => filter(true)} />
      </View>
      {!reports.length && (
        <Text style={s.hint}>
          {useful
            ? "No reports marked useful yet."
            : "New reports will appear here."}
        </Text>
      )}
      {reports.map((r) => {
        const expanded = open === r.id;
        const date = format.format(new Date(r.day + "T12:00:00Z"));
        const clock = time.format(r.savedAt);
        return (
          <View style={s.card} key={r.id}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              style={s.header}
              onPress={() => setOpen(expanded ? undefined : r.id)}
            >
              <View style={{ flex: 1, gap: 5 }}>
                <Text style={s.title}>
                  {date} · {clock} · {r.source === "local" ? "Local" : "AI"}
                </Text>
                <Text
                  numberOfLines={expanded ? undefined : 2}
                  style={expanded ? s.body : s.hint}
                >
                  {expanded ? r.text : r.text.split("\n")[0]}
                </Text>
              </View>
              <Chevron expanded={expanded} />
            </Pressable>
            {expanded && (
              <>
                {r.audit && (
                  <View style={{ gap: 6 }}>
                    <Text accessibilityRole="header" style={s.subtitle}>
                      Section decisions
                    </Text>
                    {auditLines(r.audit).map((line) => (
                      <Text key={line} style={s.hint}>
                        {line}
                      </Text>
                    ))}
                  </View>
                )}
                {trends?.id === r.id && (
                  <View style={{ gap: 6 }}>
                    <Text accessibilityRole="header" style={s.subtitle}>
                      Recent reports
                    </Text>
                    <Text style={s.hint}>{trendText(trends)}</Text>
                  </View>
                )}
                {r.memory && <MemoryCheckView check={r.memory} />}
                <VoteRow vote={r.vote} choose={(v) => choose(r.id, v)} />
                <View style={s.row}>
                  <Action
                    title="Delete report"
                    danger
                    onPress={() => remove(r.id)}
                  />
                </View>
              </>
            )}
          </View>
        );
      })}
      {more && <Action title="Show older reports" onPress={more} />}
      {!useful && reports.length > 0 && (
        <Action title="Delete all reports" danger onPress={() => remove()} />
      )}
    </View>
  );
}

export function ReportHistory() {
  const [useful, setUseful] = useState(false);
  const [limit, setLimit] = useState(20);
  const rev = useRevision();
  const [data, setData] = useState<SavedReport[]>();
  const [trends, setTrends] = useState<Trends>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let current = true;
    setFailed(false);
    historyStore()
      .then((db) =>
        Promise.all([
          db.list(useful, limit + 1),
          useful ? undefined : db.trends().catch(() => undefined),
        ]),
      )
      .then(([rows, summary]) => {
        if (current) {
          setData(rows);
          setTrends(summary);
        }
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [useful, limit, rev, retry]);
  function remove(id?: string) {
    Alert.alert(
      id ? "Delete this report?" : "Delete all reports?",
      "This permanently removes the selected reports, their feedback and saved evidence from this iPhone. Your check-ins, notes, workouts and Apple Health data stay unchanged.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            void deleteReports(id).catch(() => setFailed(true));
          },
        },
      ],
    );
  }
  if (failed)
    return (
      <View>
        <Text accessibilityRole="alert" style={s.danger}>
          Couldn’t update report history. Unlock your iPhone and try again.
        </Text>
        <Action title="Retry" onPress={() => setRetry((r) => r + 1)} />
      </View>
    );
  if (!data)
    return (
      <Skeleton loading label="Loading reports" variant="report">
        {null}
      </Skeleton>
    );
  return (
    <HistoryView
      reports={data.slice(0, limit)}
      trends={trends}
      useful={useful}
      filter={(value) => {
        if (value !== useful) {
          setData(undefined);
          setUseful(value);
          setLimit(20);
        }
      }}
      choose={rate}
      remove={remove}
      more={data.length > limit ? () => setLimit((n) => n + 20) : undefined}
    />
  );
}

const s = StyleSheet.create({
  voteRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  voteLabel: { color: c.muted, fontSize: 13, lineHeight: 19, flexShrink: 1 },
  icons: { flexDirection: "row", marginRight: -14 },
  quick: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    columnGap: 4,
  },
  voteButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  thumb: { width: 18, height: 18, tintColor: c.muted },
  down: { transform: [{ rotate: "180deg" }] },
  cross: {
    width: 15,
    height: 1.5,
    borderRadius: 1,
    backgroundColor: c.muted,
    transform: [{ rotate: "45deg" }],
  },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  action: {
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 12,
    paddingHorizontal: 9,
    backgroundColor: c.panel,
  },
  active: { backgroundColor: c.secondaryAction },
  dim: { opacity: 0.6 },
  link: { fontSize: 15, fontWeight: "600", color: c.easier },
  danger: { color: c.worsened },
  card: { backgroundColor: c.panel, borderRadius: 18, padding: 16, gap: 12 },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  title: { fontSize: 16, fontWeight: "600", color: c.text },
  subtitle: { fontSize: 15, fontWeight: "600", color: c.text },
  label: { fontSize: 15, lineHeight: 21, color: c.text },
  hint: { fontSize: 15, lineHeight: 21, color: c.muted },
  body: { fontSize: 17, lineHeight: 24, color: c.text },
});
