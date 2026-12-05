"use client";

import { IndicatorBriefThinkingBlock } from "@/components/indicators/indicator-brief-thinking-block";
import { IndicatorIntelBrief } from "@/components/indicators/indicator-intel-brief";
import { IndicatorSuggestedSteps } from "@/components/indicators/indicator-suggested-steps";
import type { IndicatorAgentBrief, IndicatorBriefSource } from "@/lib/indicator-brief-types";
import type { IndicatorIntelProfile } from "@/lib/indicator-intel-profile";
import type { IndicatorSuggestedStep } from "@/lib/indicator-suggested-actions";

export function IndicatorIntelSynthesis({
  profile,
  brief,
  suggestedSteps,
  stepsSource,
  synthesisLoading,
  thinkingTarget,
  thinkingActive,
  thinkingDurationMs,
  showThinking,
}: {
  profile: IndicatorIntelProfile;
  brief: IndicatorAgentBrief | null;
  suggestedSteps: IndicatorSuggestedStep[];
  stepsSource: IndicatorBriefSource;
  synthesisLoading: boolean;
  thinkingTarget: string;
  thinkingActive: boolean;
  thinkingDurationMs: number;
  showThinking: boolean;
}) {
  const showBrief = Boolean(brief) && !synthesisLoading;
  const showThinkingInAssessment =
    !showBrief &&
    Boolean(thinkingTarget) &&
    (showThinking || synthesisLoading);

  if (!showThinkingInAssessment && !showBrief) return null;

  return (
    <div className="space-y-3">
      {showThinkingInAssessment && (
        <section className="rounded-xl border border-foreground/10 overflow-hidden">
          <div className="flex items-baseline justify-between gap-3 border-b border-foreground/12 px-4 py-3 md:px-5">
            <span className="text-[12px] uppercase tracking-[0.18em] text-foreground/65">
              Assessment
            </span>
            <span className="text-[12px] text-foreground/55">Investigation assistant</span>
          </div>
          <div className="p-4 md:p-5">
            <IndicatorBriefThinkingBlock
              targetText={thinkingTarget}
              active={thinkingActive}
              durationMs={thinkingDurationMs}
              defaultExpanded
              inline
              tone="operational"
            />
          </div>
        </section>
      )}

      {showBrief && brief && (
        <>
          <IndicatorIntelBrief profile={profile} agentBrief={brief} />
          <IndicatorSuggestedSteps
            steps={suggestedSteps}
            stepsSource={stepsSource}
            defaultExpanded={false}
          />
        </>
      )}
    </div>
  );
}
