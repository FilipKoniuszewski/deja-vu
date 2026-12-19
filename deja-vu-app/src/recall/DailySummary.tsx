import { recoveryRows } from "./recoveryRows";
import { ReportSourceLink } from "./ReportSourceLink";
import { reportSections } from "./reportSections";
import { clock } from "../health/formatWorkout";
import { DailyVote } from "../history/ReportHistory";
import { useState, type ReactNode } from "react";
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
import { BaselineValues } from "./BaselineComparison";
import { awaitingReport, matchCount, type DailyReport } from "./heldReport";
import type { DailyPreview } from "./dailyReport";
import { useReportMotion } from "./ReportControls";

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
  const awaiting = awaitingReport(ai, preview, failed);
  const loading = !preview && !failed && !ai?.text && !awaiting;
  const local = !!(preview?.training || preview?.recovery);
  const [disclosed, disclose] = useState(false);
  const aside = !!ai?.text || awaiting;
  const expanded = aside && disclosed;
  const { context: today, sections } = reportSections(ai?.text ?? "");
  const [context, showContext] = useState(false);
  const metric = preview?.nextVsPrior
    ? "HRV vs. your average"
    : "Average HRV change";
  const coverage = preview?.hrvPairCount
    ? ` · ${preview.hrvPairCount} pairs`
    : "";
  const label = metric + coverage;
  const value = preview?.nextVsPrior ?? preview?.averageHrv;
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
  if (ai && !awaiting && ai.status !== "ready" && ai.status !== "limit") {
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
      limit: "AI report limit reached.",
    }[ai.status];
  const notes = [
    checkIn?.error,
    status,
    ai?.unsaved && "This report couldn’t be saved to history.",
  ].filter((note): note is string => !!note);
  const localReport = (
    <View>
      {preview?.training && (
        <StoryStep
          label="Training"
          color={c.accentText}
          last={!preview.recovery}
        >
          <Text style={s.observation}>{emphasized(preview.training)}</Text>
        </StoryStep>
      )}
      {preview?.recovery && (
        <StoryStep label="The next morning" color={c.easier} last>
          <Text style={s.observation}>{emphasized(preview.recovery)}</Text>
        </StoryStep>
      )}
      {preview?.averageHrv && (
        <>
          <Pressable
            style={({ pressed }) => [
              s.line,
              s.hrv,
              local && s.divider,
              { opacity: pressed ? 0.65 : 1 },
            ]}
            disabled={!preview.baseline}
            accessibilityRole={preview.baseline ? "button" : "text"}
            accessibilityState={
              preview.baseline ? { expanded: context } : undefined
            }
            accessibilityLabel={
              preview.nextVsPrior
                ? "Next morning HRV compared with your previous 28-day average" +
                  coverage +
                  ", " +
                  value
                : label + " " + value
            }
            accessibilityHint={
              preview.baseline
                ? "Compare with previous 28-day averages"
                : undefined
            }
            onPress={() => {
              animate();
              showContext(!context);
            }}
          >
            <Text style={[s.note, { flexShrink: 1 }]}>{label}</Text>
            <Text style={s.reportValue}>{value}</Text>
            {preview.baseline && <Chevron expanded={context} />}
          </Pressable>
          {context && preview.baseline && (
            <View style={{ marginTop: 8 }}>
              {preview.nextVsPrior && (
                <View style={[s.line, { marginBottom: 12 }]}>
                  <Text style={s.note}>Average HRV change</Text>
                  <Text style={s.link}>{preview.averageHrv}</Text>
                </View>
              )}
              <BaselineValues average={preview.baseline} horizon={1} />
              <Text style={s.note}>
                For each date, we compare both mornings with your average over
                the previous 28 days. Only dates with enough history are
                included.
              </Text>
            </View>
          )}
        </>
      )}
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
  hrv: { minHeight: 44 },
  divider: {
    minHeight: 50,
    marginTop: 18,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: c.tileEdge,
  },
  observation: { fontSize: 16, lineHeight: 24, color: c.text },
  reportValue: {
    fontSize: 17,
    fontWeight: "600",
    color: c.text,
    fontVariant: ["tabular-nums"],
    marginLeft: "auto",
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
