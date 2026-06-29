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
  briefSource,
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
  briefSource: IndicatorBriefSource;
  suggestedSteps: IndicatorSuggestedStep[];
  stepsSource: IndicatorBriefSource;
  synthesisLoading: boolean;
  thinkingTarget: string;
  thinkingActive: boolean;
  thinkingDurationMs: number;
  showThinking: boolean;
}) {
  const showBrief = Boolean(brief) && !synthesisLoading;
  const showThinkingBlock =
    Boolean(thinkingTarget) && (showThinking || (synthesisLoading && !brief));

  if (!showThinkingBlock && !showBrief) return null;

  return (
    <div className="space-y-3">
      {showThinkingBlock && (
        <IndicatorBriefThinkingBlock
          targetText={thinkingTarget}
          active={thinkingActive}
          durationMs={thinkingDurationMs}
          defaultExpanded={thinkingActive}
        />
      )}

      {showBrief && brief && (
        <>
          <IndicatorIntelBrief
            profile={profile}
            agentBrief={brief}
            briefSource={briefSource}
          />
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
