import { describe, expect, it } from "vitest";
import {
  describeLookupSessionNarrative,
  explainLookupScore,
  formatLookupActionReply,
  formatRoundedScore,
  isLookupScoreQuestion,
} from "@/lib/agent/reply-presentation";
import type { AgentLookupActiveSession } from "@/lib/agent/lookup-research-context";

const session: AgentLookupActiveSession = {
  sessionId: "ses_1",
  value: "203.0.113.50",
  normalizedValue: "203.0.113.50",
  indicatorType: "ip",
  hasBrief: false,
  hasEnrichment: true,
  score: 720,
  severity: "high",
  vendorSourceCount: 2,
  evidenceCount: 4,
};

describe("isLookupScoreQuestion", () => {
  it("detects score explanation prompts", () => {
    expect(isLookupScoreQuestion("what does this score mean?")).toBe(true);
    expect(isLookupScoreQuestion("explain the scoring on this lookup")).toBe(true);
    expect(isLookupScoreQuestion("refresh enrichment")).toBe(false);
  });
});

describe("explainLookupScore", () => {
  it("uses rounded score on 0-1000 scale and connects evidence", () => {
    const text = explainLookupScore(session);
    expect(text).toContain("**720**");
    expect(text).toContain("1000");
    expect(text).toContain("4 evidence factors");
    expect(text).toContain("computed from evidence");
    expect(text).not.toContain("720.");
  });

  it("guides when score is missing", () => {
    const text = explainLookupScore({ ...session, score: undefined, severity: undefined });
    expect(text).toContain("doesn't have a computed score");
    expect(text).toContain("refresh enrichment");
  });

  it("leads with the noise-suppression reason for a benign-consensus score", () => {
    const text = explainLookupScore({
      ...session,
      value: "example.com",
      normalizedValue: "example.com",
      indicatorType: "domain",
      score: 5,
      severity: "benign",
      evidenceCount: 9,
      noiseSuppressed: true,
      suppressedFromScore: 57,
    });
    // Verdict-first: why it's low, not the mechanics.
    expect(text).toContain("held it there deliberately");
    expect(text).toContain("detection-grade sources");
    expect(text).toMatch(/clean/i);
    expect(text).toContain("unverified");
    // Names the pre-suppression score.
    expect(text).toContain("**57**");
    // Does NOT fall through to the generic evidence-count template.
    expect(text).not.toContain("9 evidence factors contributed");
  });
});

describe("formatLookupActionReply", () => {
  it("frames refresh as enrichment with analyst context", () => {
    const text = formatLookupActionReply(
      [
        {
          id: "a1",
          kind: "lookup_refresh",
          label: "Refresh 203.0.113.50",
          payload: { sessionId: "ses_1" },
        },
      ],
      { activeSession: session }
    );
    expect(text).toContain("re-query vendor sources");
    expect(text).toContain("Approve");
    expect(text).not.toMatch(/^Refresh/);
  });
});

describe("describeLookupSessionNarrative", () => {
  it("summarizes active session without raw dumps", () => {
    const text = describeLookupSessionNarrative({
      activeTabKind: "lookup",
      activeSession: session,
      bulkValues: [],
      recentHistory: [],
    });
    expect(text).toContain("203.0.113.50");
    expect(text).toContain(formatRoundedScore(720));
  });
});
