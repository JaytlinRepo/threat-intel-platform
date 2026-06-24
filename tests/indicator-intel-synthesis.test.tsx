/** @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { describe, expect, it, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { IndicatorIntelSynthesis } from "@/components/indicators/indicator-intel-synthesis";
import type { IndicatorIntelProfile } from "@/lib/indicator-intel-profile";

const profile: IndicatorIntelProfile = {
  assessment: {
    headline: "Block",
    summary: "Suspicious IP",
    verdictLine: "Score 700/1000.",
    reasoning: [],
  },
  platform: { links: [], linkCount: 0 },
  external: { bullets: [], sourceLinks: [], loading: false },
  unifiedBullets: [],
  suggestedSteps: [],
};

describe("IndicatorIntelSynthesis", () => {
  afterEach(() => {
    cleanup();
  });

  it("shows the thinking block while synthesis is loading", () => {
    render(
      <IndicatorIntelSynthesis
        profile={profile}
        brief={null}
        briefSource="deterministic"
        suggestedSteps={[]}
        stepsSource="deterministic"
        synthesisLoading
        thinkingTarget="Looking at 203.0.113.10 and preparing a summary for you."
        thinkingActive
        thinkingDurationMs={0}
        showThinking
      />
    );

    expect(screen.getByText("Thinking…")).toBeInTheDocument();
    expect(screen.queryByText("Intel brief")).not.toBeInTheDocument();
  });

  it("shows the brief after synthesis completes", () => {
    render(
      <IndicatorIntelSynthesis
        profile={profile}
        brief={{
          headline: "Block this IP",
          summary: "C2 infrastructure",
          bullets: ["Seen in your network"],
          sourceLinks: [],
        }}
        briefSource="azure"
        suggestedSteps={[]}
        stepsSource="azure"
        synthesisLoading={false}
        thinkingTarget="Finished synthesis."
        thinkingActive={false}
        thinkingDurationMs={3200}
        showThinking
      />
    );

    expect(screen.getByText("Intel brief")).toBeInTheDocument();
    expect(screen.getByText("Block this IP")).toBeInTheDocument();
    expect(screen.getByText("Thought for 3s")).toBeInTheDocument();
    expect(screen.queryByText("Finished synthesis.")).not.toBeInTheDocument();
  });
});
