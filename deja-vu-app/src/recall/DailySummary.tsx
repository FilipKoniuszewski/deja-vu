import { reportSections } from "./reportSections";
import { clock } from "../health/formatWorkout";
import { DailyVote } from "../history/ReportHistory";
import { useState, type ReactNode } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Chevron } from "../Chevron";
import { colors as c } from "../colors";
import { Skeleton } from "../Skeleton";
import type { MorningCheckInState } from "../checkin/MorningCheckIn";
import { StoryStep } from "../StoryStep";
import {
  checkInTool,
  ReportTools,
  toolIcons,
  type ReportTool,
} from "./ReportTools";
import { BaselineValues } from "./BaselineComparison";
import type { ReportView } from "./reportSession";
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

function Observation({
  title,
  body,
  color,
  last,
}: {
  title: string;
  body: string;
  color: string;
  last: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [overflow, setOverflow] = useState(false);
  const animate = useReportMotion();
  const lines = 3;
  const content = emphasized(body);
  return (
    <Pressable
      disabled={!overflow}
      accessibilityRole={overflow ? "button" : "text"}
      accessibilityLabel={title + ". " + body}
      accessibilityState={overflow ? { expanded } : undefined}
      accessibilityHint={
        overflow
          ? expanded
            ? "Collapse observation"
            : "Read full observation"
          : undefined
      }
      onPress={() => {
        animate();
        setExpanded(!expanded);
      }}
      style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1 })}
    >
      <StoryStep
        label={title}
        color={color}
        last={last}
        detail={overflow && <Chevron expanded={expanded} />}
      >
        <View>
          {/* Web previews show full copy because line measurement is native. */}
          {Platform.OS !== "web" && (
            <Text
              accessible={false}
              accessibilityElementsHidden
              pointerEvents="none"
              style={[
                s.observation,
                { position: "absolute", left: 0, right: 0, opacity: 0 },
              ]}
              onTextLayout={(e) => {
                const longer = e.nativeEvent.lines.length > lines;
                setOverflow(longer);
                if (!longer) setExpanded(false);
              }}
            >
              {content}
            </Text>
          )}
          <Text
            style={s.observation}
            numberOfLines={
              Platform.OS === "web" || expanded ? undefined : lines
            }
          >
            {content}
          </Text>
        </View>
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
  ai?: ReportView & { regenerate: () => void };
  preview?: DailyPreview;
  failed: boolean;
}) {
  const { fontScale } = useWindowDimensions();
  const loading = !preview && !failed;
  const local = !!(preview?.training || preview?.recovery);
  const [disclosed, disclose] = useState<string>();
  const expanded = !!ai?.text && disclosed === ai.text;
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
  if (ai?.text && (local || preview?.averageHrv))
    tools.push({
      id: "local",
      icon: toolIcons.local,
      label: "Local",
      wide: expanded ? "Hide local summary" : "View local summary",
      spoken: expanded ? "Hide local summary" : "View local summary",
      expanded,
      onPress: () => {
        animate();
        disclose(expanded ? undefined : ai.text);
      },
    });
  if (ai && ai.status !== "ready" && ai.status !== "limit") {
    const spoken = ai.text ? "Update AI report" : "Generate AI report";
    tools.push({
      id: "ai",
      icon: toolIcons.ai,
      label: ai.text ? "Update" : "Generate",
      wide: spoken,
      spoken,
      disabled: ai.status === "loading",
      onPress: ai.regenerate,
    });
  }
  const status =
    ai &&
    {
      ready: null,
      changed: ai.text ? null : "No saved report for today.",
      loading: "Writing your AI report…",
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
        <Observation
          title="Training"
          body={preview.training}
          color={c.accentText}
          last={!preview.recovery}
        />
      )}
      {preview?.recovery && (
        <Observation
          title="The next morning"
          body={preview.recovery}
          color={c.easier}
          last
        />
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
  const hasBody =
    loading || failed || !!ai?.text || local || !!preview?.averageHrv;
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
                    <StoryStep
                      key={title + i}
                      label={title}
                      color={sectionColors[title] ?? c.easier}
                      last={i === sections.length - 1}
                    >
                      {!!detail && <Text style={s.note}>{detail}</Text>}
                      <Text style={s.observation}>{emphasized(body)}</Text>
                    </StoryStep>
                  ))}
                </>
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
