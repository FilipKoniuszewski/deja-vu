import { DailyVote } from "../history/ReportHistory";
import { useState } from "react";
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
import { BaselineValues } from "./BaselineComparison";
import type { ReportView } from "./reportSession";
import type { DailyPreview } from "./dailyReport";
import { useReportMotion } from "./ReportControls";

function Observation({ title, body }: { title: string; body: string }) {
  const [expanded, setExpanded] = useState(false);
  const [overflow, setOverflow] = useState(false);
  const animate = useReportMotion();
  const lines = 4;
  const content = body
    .split(/(\d+ of (?:the )?\d+(?: comparisons)?)/g)
    .map((part, i) =>
      i % 2 ? (
        <Text key={i} style={{ fontWeight: "700" }}>
          {part}
        </Text>
      ) : (
        part
      ),
    );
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
      style={({ pressed }) => ({ gap: 3, opacity: pressed ? 0.65 : 1 })}
    >
      <View style={s.line}>
        <Text style={s.caption}>{title}</Text>
        {overflow && <Chevron expanded={expanded} />}
      </View>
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
          numberOfLines={Platform.OS === "web" || expanded ? undefined : lines}
        >
          {content}
        </Text>
      </View>
    </Pressable>
  );
}

/** Daily observations and their coverage. The search and all private data reads stay in SimilarMornings. */
export function DailySummary({
  preview,
  failed,
  ai,
}: {
  ai?: ReportView & { regenerate: () => void };
  preview?: DailyPreview;
  failed: boolean;
}) {
  const { fontScale } = useWindowDimensions();
  const loading = !preview && !failed;
  const local = !!(preview?.training || preview?.recovery);
  const [disclosed, disclose] = useState<string>();
  const expanded = !!ai?.text && disclosed === ai.text;
  const showLocal = !ai?.text || expanded;
  const hasObservations = !!ai?.text || local;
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
  return (
    <View
      style={{
        paddingTop: 6,
        paddingBottom:
          preview?.averageHrv && !(context && preview.baseline) ? 6 : 20,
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
            <Text style={s.note}>Couldn’t refresh. Tap Explore to retry.</Text>
          )}
          {preview && (
            <View style={hasObservations ? s.coverage : { gap: 4 }}>
              <Text style={hasObservations ? s.caption : s.headline}>
                {preview.headline}
              </Text>
              {preview.workoutSummary && (
                <Text style={hasObservations ? s.note : s.observation}>
                  {preview.workoutSummary}
                </Text>
              )}
            </View>
          )}
          {ai?.text && (
            <View style={{ marginTop: 14, gap: 6 }}>
              <Text style={s.caption}>AI report</Text>
              <Text style={s.observation}>{ai.text}</Text>
              {ai.versionId && (
                <View style={{ marginTop: 12 }}>
                  <DailyVote key={ai.versionId} id={ai.versionId} />
                </View>
              )}
              {ai.unsaved && (
                <Text style={s.note}>
                  This report couldn’t be saved to history.
                </Text>
              )}
              {local && (
                <Pressable
                  style={s.action}
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  onPress={() => {
                    animate();
                    disclose(expanded ? undefined : ai.text);
                  }}
                >
                  <Text style={s.actionText}>
                    {expanded ? "Hide local summary" : "View local summary"}
                  </Text>
                  <Chevron expanded={expanded} />
                </Pressable>
              )}
            </View>
          )}
          {showLocal && preview?.training && (
            <View style={{ marginTop: 14 }}>
              <Observation title="Training" body={preview.training} />
            </View>
          )}
          {showLocal && preview?.recovery && (
            <View style={{ marginTop: 14 }}>
              <Observation title="The next morning" body={preview.recovery} />
            </View>
          )}
          {ai && ai.status !== "ready" && (
            <View style={{ marginTop: 12 }}>
              <Text accessibilityLiveRegion="polite" style={s.note}>
                {
                  {
                    loading: "Writing your AI report…",
                    changed: "No current AI report for this view.",
                    offline:
                      "AI report unavailable. Showing your local summary.",
                    rejected:
                      "Couldn’t verify an AI report. Showing your local summary.",
                    limit:
                      "AI report limit reached. Showing your local summary.",
                  }[ai.status]
                }
              </Text>
              {ai.status !== "loading" && ai.status !== "limit" && (
                <Pressable
                  accessibilityRole="button"
                  style={s.action}
                  onPress={ai.regenerate}
                >
                  <Text style={s.actionText}>Regenerate AI report</Text>
                </Pressable>
              )}
            </View>
          )}
          {preview?.averageHrv && (
            <>
              <Pressable
                style={({ pressed }) => [
                  s.line,
                  { marginTop: 8, minHeight: 44, opacity: pressed ? 0.65 : 1 },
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
                    For each date, we compare both mornings with your average
                    over the previous 28 days. Only dates with enough history
                    are included.
                  </Text>
                </View>
              )}
            </>
          )}
        </View>
      </Skeleton>
    </View>
  );
}

const s = StyleSheet.create({
  action: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44 },
  actionText: {
    fontSize: 15,
    fontWeight: "600",
    color: c.easier,
    flexShrink: 1,
  },
  coverage: {
    flexDirection: "row",
    alignItems: "baseline",
    flexWrap: "wrap",
    columnGap: 12,
    rowGap: 2,
  },
  headline: { color: c.text, fontSize: 21, lineHeight: 27, fontWeight: "700" },
  caption: { color: c.muted, fontSize: 14, lineHeight: 20, fontWeight: "600" },
  observation: { fontSize: 16, lineHeight: 23, color: c.text },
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
  note: { color: c.muted, fontSize: 14, lineHeight: 20 },
});
