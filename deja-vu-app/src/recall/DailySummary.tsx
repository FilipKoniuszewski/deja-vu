import { recoveryRows } from "./recoveryRows";
import { OpenReportDay, ReportSourceLink } from "./ReportSourceLink";
import { experienceDate } from "./dailyExperience";
import { reportSections } from "./reportSections";
import { clock } from "../health/formatWorkout";
import { DailyVote } from "../history/ReportHistory";
import { useContext, useState, type ReactNode } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Chevron } from "../Chevron";
import { colors as c } from "../colors";
import { Skeleton } from "../Skeleton";
import {
  checkInTime,
  type MorningCheckInState,
} from "../checkin/MorningCheckIn";
import { morningText } from "../health/dayText";
import { StoryStep, StoryText } from "../StoryStep";
import {
  checkInTool,
  ReportTools,
  toolIcons,
  type ReportTool,
} from "./ReportTools";
import { signedPercent } from "./baselineContext";
import {
  awaitingReport,
  matchCount,
  showReportAction,
  type DailyReport,
} from "./heldReport";
import type { DailyPreview } from "./dailyReport";
import { useReportMotion } from "./ReportControls";

const dev = typeof __DEV__ !== "undefined" && __DEV__;

const sectionColors: Record<string, string> = {
  Training: c.accentText,
  "Something familiar": c.fitness,
};

// Bold counts stay on one line through non-breaking spaces.
function emphasized(text: string) {
  return text
    .split(/(\d+ (?:out )?of (?:the |those )?\d+(?: comparisons)?)/g)
    .map((part, i) =>
      i % 2 ? (
        <Text key={i} style={{ fontWeight: "700" }}>
          {part.replace(/ (?!comparisons)/g, "\u00A0")}
        </Text>
      ) : (
        part
      ),
    );
}

function ReportBody({ title, body }: { title: string; body: string }) {
  const recovery = title === "Recovery" ? recoveryRows(body) : undefined;
  if (!recovery) return <Text style={s.observation}>{emphasized(body)}</Text>;
  return (
    <View style={{ gap: 10 }}>
      {!!recovery.group && <Text style={s.note}>{recovery.group}</Text>}
      {recovery.rows.map(({ label, arrow, text }) => (
        <View key={label} style={{ gap: 2 }}>
          <Text style={[s.note, { fontWeight: "600" }]}>{label}</Text>
          <View style={{ flexDirection: "row", gap: 6 }}>
            {!!arrow && (
              <Text
                accessibilityElementsHidden
                importantForAccessibility="no"
                style={[s.observation, { color: c.muted }]}
              >
                {arrow}
              </Text>
            )}
            <Text style={[s.observation, { flex: 1 }]}>{emphasized(text)}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

// Today is known from the check-in, so it is written at once. The past follows.
function Awaiting({
  checkIn,
  preview,
}: {
  checkIn?: MorningCheckInState;
  preview?: DailyPreview;
}) {
  const entry = checkIn?.entry;
  const found = matchCount(preview?.headline);
  return (
    <View>
      {entry && (
        <StoryStep
          label="Today"
          detail={checkInTime(entry)}
          color={c.unchanged}
        >
          <StoryText>
            {entry.status === "saved"
              ? morningText(entry.scores)
              : "You skipped the check-in."}
          </StoryText>
        </StoryStep>
      )}
      <StoryStep label="Looking back" color={c.fitness} last>
        <Text
          accessibilityLiveRegion="polite"
          style={[s.observation, { color: c.muted }]}
        >
          {found
            ? `Reading ${found.count} ${found.noun}…`
            : "Finding similar mornings…"}
        </Text>
        <Skeleton loading variant="prose" label="Writing your AI report">
          {null}
        </Skeleton>
      </StoryStep>
    </View>
  );
}

const average =
  "Your average covers the 28 days before each date. Only dates with enough history count";

/** HRV on the matched mornings and the mornings after, as the last step of the local summary. */
function HrvStep({ preview }: { preview: DailyPreview }) {
  const [open, setOpen] = useState(false);
  const animate = useReportMotion();
  const { averageHrv, baseline, hrvPairCount } = preview;
  if (!averageHrv) return null;
  // Percentages lead only when they cover every morning behind the change in ms.
  const lead = preview.nextVsPrior ? baseline : undefined;
  const count = hrvPairCount ? ` · ${hrvPairCount} pairs` : "";
  const label = (lead ? "HRV vs. your average" : "HRV") + count;
  const values = baseline && {
    before: signedPercent(baseline.before),
    after: signedPercent(baseline.after),
  };
  const dates = baseline && `Based on ${baseline.count} dates`;
  const [title, value] = lead
    ? ["Average change", averageHrv]
    : ["vs. your average", `${values?.before} → ${values?.after}`];
  const spoken = [
    label,
    lead
      ? `Similar morning ${values?.before}, next morning ${values?.after}`
      : `Average change by the next morning ${averageHrv}`,
    ...(open && values
      ? [
          lead
            ? `Average change ${averageHrv}`
            : `Compared with your average, similar morning ${values.before}, next morning ${values.after}`,
          average,
          dates,
        ]
      : []),
  ].join(". ");
  return (
    <Pressable
      disabled={!baseline}
      accessibilityRole={baseline ? "button" : "text"}
      accessibilityState={baseline ? { expanded: open } : undefined}
      accessibilityLabel={spoken}
      accessibilityHint={
        baseline ? "Shows how your HRV was compared" : undefined
      }
      onPress={() => {
        animate();
        setOpen(!open);
      }}
      style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1 })}
    >
      <StoryStep
        label={label}
        color={c.easier}
        last
        detail={baseline && <Chevron expanded={open} />}
      >
        {lead ? (
          <View style={s.values}>
            <View>
              <Text style={s.value}>{values?.before}</Text>
              <Text style={s.note}>Similar morning</Text>
            </View>
            <Text style={[s.value, { color: c.steel }]}>→</Text>
            <View>
              <Text style={s.value}>{values?.after}</Text>
              <Text style={s.note}>Next morning</Text>
            </View>
          </View>
        ) : (
          <View>
            <Text style={s.value}>{averageHrv}</Text>
            <Text style={s.note}>Average change by the next morning</Text>
          </View>
        )}
        {open && baseline && (
          <View style={{ gap: 8, marginTop: 12 }}>
            <View style={s.line}>
              <Text style={s.note}>{title}</Text>
              <Text style={s.link}>{value}</Text>
            </View>
            <Text style={s.note}>
              {average}. {dates}.
            </Text>
          </View>
        )}
      </StoryStep>
    </Pressable>
  );
}

/** Daily observations and their coverage. The search and all private data reads stay in SimilarMornings. */
export function DailySummary({
  preview,
  failed,
  ai,
  checkIn,
  action,
}: {
  checkIn?: MorningCheckInState;
  /** Main action, shown directly below the report and above its tools. */
  action?: ReactNode;
  ai?: DailyReport;
  preview?: DailyPreview;
  failed: boolean;
}) {
  const { fontScale } = useWindowDimensions();
  const jump = useContext(OpenReportDay);
  const awaiting = awaitingReport(ai, preview, failed);
  const loading = !preview && !failed && !ai?.text && !awaiting;
  const example = preview?.experience;
  const local = !!(preview?.training || preview?.recovery || example);
  const [disclosed, disclose] = useState(false);
  const aside = !!ai?.text || awaiting;
  const expanded = aside && disclosed;
  const { context: today, sections } = reportSections(ai?.text ?? "");
  const animate = useReportMotion();
  const tools: ReportTool[] = checkIn ? [checkInTool(checkIn)] : [];
  // Hold the local summary's place while mornings are still being compared.
  const comparing = !preview && !failed;
  if (aside && (comparing || local || preview?.averageHrv))
    tools.push({
      id: "local",
      icon: toolIcons.local,
      label: "Local",
      wide: expanded ? "Hide local summary" : "View local summary",
      spoken: expanded ? "Hide local summary" : "View local summary",
      expanded,
      disabled: comparing,
      onPress: () => {
        animate();
        disclose(!expanded);
      },
    });
  if (ai && !awaiting && showReportAction(ai.status, dev)) {
    const spoken = ai.text ? "Update AI report" : "Generate AI report";
    tools.push({
      id: "ai",
      icon: toolIcons.ai,
      label: ai.text ? "Update" : "Generate",
      wide: spoken,
      spoken,
      disabled: ai.status === "loading" || !ai.regenerate,
      onPress: () => ai.regenerate?.(),
    });
  }
  const status =
    ai &&
    {
      ready: null,
      changed: ai.text ? null : "No saved report for today.",
      loading: awaiting ? null : "Writing your AI report…",
      offline: ai.text
        ? "Couldn’t update the report."
        : "AI report unavailable.",
      rejected: ai.text
        ? "Couldn’t verify an update."
        : "Couldn’t verify an AI report.",
      limit: dev
        ? "Last request reached a limit. You can try manually."
        : "AI report limit reached.",
    }[ai.status];
  const notes = [
    checkIn?.error,
    status,
    ai?.unsaved && "This report couldn’t be saved to history.",
  ].filter((note): note is string => !!note);
  const localReport = (
    <View>
      {example && (
        <Pressable
          accessibilityRole={jump ? "button" : "text"}
          accessibilityHint={jump ? "Opens the day in Daily" : undefined}
          disabled={!jump}
          onPress={() => jump?.(example.date)}
          style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1 })}
        >
          <StoryStep
            label="One experience"
            color={c.fitness}
            detail={jump && <Chevron direction="right" />}
            last={!preview.recovery && !preview.averageHrv}
          >
            <Text style={s.note}>{experienceDate(example)}</Text>
            <Text style={s.observation}>{example.body}</Text>
          </StoryStep>
        </Pressable>
      )}
      {preview?.training && (
        <StoryStep
          label="Training"
          color={c.accentText}
          last={!preview.recovery && !preview.averageHrv}
        >
          <Text style={s.observation}>{emphasized(preview.training)}</Text>
        </StoryStep>
      )}
      {preview?.recovery && (
        <StoryStep
          label="The next morning"
          color={c.easier}
          last={!preview.averageHrv}
        >
          <Text style={s.observation}>{emphasized(preview.recovery)}</Text>
        </StoryStep>
      )}
      {preview && <HrvStep preview={preview} />}
    </View>
  );
  const hasBody = loading || failed || aside || local || !!preview?.averageHrv;
  return (
    <View style={{ gap: 16 }}>
      {hasBody && (
        <View
          style={{
            minHeight: loading ? Math.ceil(135 * fontScale) + 60 : undefined,
          }}
        >
          <Skeleton
            loading={loading}
            variant="report"
            label="Finding similar mornings"
          >
            <View>
              {failed && (
                <Text style={s.note}>
                  Couldn’t refresh. Tap Explore to retry.
                </Text>
              )}
              {ai?.text ? (
                <>
                  <StoryStep
                    label="Today"
                    detail={
                      ai.restoredAt !== undefined
                        ? "Saved " + clock.format(ai.restoredAt)
                        : undefined
                    }
                    color={c.unchanged}
                    last={!sections.length}
                  >
                    <Text style={s.observation}>{today}</Text>
                  </StoryStep>
                  {sections.map(({ title, body, detail }, i) => (
                    <ReportSourceLink
                      key={title + i}
                      title={title}
                      detail={detail}
                      sources={ai.sources}
                    >
                      {(indicator) => (
                        <StoryStep
                          detail={indicator}
                          label={title}
                          color={sectionColors[title] ?? c.easier}
                          last={i === sections.length - 1}
                        >
                          {!!detail && <Text style={s.note}>{detail}</Text>}
                          <ReportBody title={title} body={body} />
                        </StoryStep>
                      )}
                    </ReportSourceLink>
                  ))}
                </>
              ) : awaiting ? (
                <Awaiting checkIn={checkIn} preview={preview} />
              ) : (
                localReport
              )}
            </View>
          </Skeleton>
        </View>
      )}
      {action}
      {tools.length > 0 && <ReportTools tools={tools} />}
      {expanded && localReport}
      {notes.map((note) => (
        <Text
          key={note}
          accessibilityLiveRegion="polite"
          style={[s.note, { textAlign: "center" }]}
        >
          {note}
        </Text>
      ))}
      {ai?.text && ai.versionId && (
        <DailyVote key={ai.versionId} id={ai.versionId} />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  observation: { fontSize: 16, lineHeight: 24, color: c.text },
  values: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    columnGap: 14,
  },
  value: {
    color: c.text,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  line: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
    flexWrap: "wrap",
  },
  link: { color: c.text, fontWeight: "700", fontSize: 15 },
  note: { color: c.muted, fontSize: 13, lineHeight: 19 },
});
