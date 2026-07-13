import { describe, expect, it } from "vitest";
import { isLookupSessionScopedQuestion } from "@/lib/agent/lookup-session-scope";
import type { AgentLookupActiveSession } from "@/lib/agent/lookup-research-context";

const session: AgentLookupActiveSession = {
  sessionId: "s1",
  value: "69.5.169.131",
  normalizedValue: "69.5.169.131",
  indicatorType: "ip",
  hasBrief: true,
  hasEnrichment: true,
  score: 640,
  severity: "high",
  vendorSourceCount: 4,
  evidenceCount: 6,
};

describe("isLookupSessionScopedQuestion", () => {
  it("treats bare deictic explain/assess requests as the active lookup", () => {
    // Regression: "explain this to me" used to fall through to a web search.
    for (const q of [
      "explain this to me",
      "break this down",
      "summarize it",
      "walk me through it",
      "tell me about it",
      "assess this for me",
      "what is this",
    ]) {
      expect(isLookupSessionScopedQuestion(q, session), q).toBe(true);
    }
  });

  it("still matches value references + analytic follow-ups", () => {
    expect(isLookupSessionScopedQuestion("is this malicious", session)).toBe(true);
    expect(isLookupSessionScopedQuestion("what does the score mean", session)).toBe(true);
    expect(isLookupSessionScopedQuestion("who is behind 69.5.169.131", session)).toBe(true);
  });

  it("does NOT hijack standalone questions about a named entity", () => {
    expect(isLookupSessionScopedQuestion("what is CVE-2024-1234", session)).toBe(false);
    expect(isLookupSessionScopedQuestion("tell me about APT29", session)).toBe(false);
    expect(isLookupSessionScopedQuestion("explain T1566 phishing", session)).toBe(false);
  });

  it("requires an active session", () => {
    expect(isLookupSessionScopedQuestion("explain this to me", undefined)).toBe(false);
  });
});
