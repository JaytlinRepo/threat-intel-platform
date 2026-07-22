import { describe, expect, it } from "vitest";
import {
  isBareAffirmative,
  isLookupSessionScopedQuestion,
  resolveAffirmativeFollowUp,
} from "@/lib/agent/lookup-session-scope";
import type { AgentLookupActiveSession } from "@/lib/agent/lookup-research-context";
import type { AgentMessage } from "@/lib/agent/types";

function assistant(content: string): AgentMessage {
  return { id: "a", role: "assistant", content, mode: "agent", at: "" };
}
function user(content: string): AgentMessage {
  return { id: "u", role: "user", content, mode: "agent", at: "" };
}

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

describe("isBareAffirmative", () => {
  it("matches bare acceptances of the assistant's offer", () => {
    for (const q of ["yes", "Yes", "yeah", "sure", "ok", "go ahead", "do it", "yes please", "please do", "absolutely"]) {
      expect(isBareAffirmative(q), q).toBe(true);
    }
  });

  it("does NOT match affirmatives that carry their own content", () => {
    for (const q of ["yes but what about 1.2.3.4", "sure, look up example.com", "no", "what is this"]) {
      expect(isBareAffirmative(q), q).toBe(false);
    }
  });
});

describe("resolveAffirmativeFollowUp", () => {
  it("acts on a single-entity domain pivot offer", () => {
    const messages = [
      user("who runs the PTR domain?"),
      assistant(
        "The PTR resolves to arosscloud.com. Want me to look up **arosscloud.com** to see whether other IPs in that hosting block share similar botnet_cc classifications?"
      ),
    ];
    expect(resolveAffirmativeFollowUp(messages)).toEqual({
      kind: "act",
      question: "look up arosscloud.com",
    });
  });

  it("acts on CVE, technique, and actor pivots with canonical prompts", () => {
    expect(resolveAffirmativeFollowUp([assistant("Want me to pull more on **CVE-2024-1234**?")])).toEqual(
      { kind: "act", question: "what is CVE-2024-1234" }
    );
    expect(resolveAffirmativeFollowUp([assistant("Want me to break down **T1059** here?")])).toEqual({
      kind: "act",
      question: "explain T1059",
    });
    expect(resolveAffirmativeFollowUp([assistant("Want me to dig deeper on **APT29**?")])).toEqual({
      kind: "act",
      question: "tell me about APT29",
    });
  });

  it("asks which one when the offer names two distinct entities", () => {
    const result = resolveAffirmativeFollowUp([
      assistant("Want me to look into **1.2.3.4** or **5.6.7.8** next?"),
    ]);
    expect(result?.kind).toBe("clarify");
    if (result?.kind === "clarify") {
      expect(result.prompt).toContain("**1.2.3.4**");
      expect(result.prompt).toContain("**5.6.7.8**");
    }
  });

  it("acts (not clarify) when the same entity is bolded twice", () => {
    expect(
      resolveAffirmativeFollowUp([
        assistant("Want me to look up **example.com** — I can pull more on **example.com**?"),
      ])
    ).toEqual({ kind: "act", question: "look up example.com" });
  });

  it("returns null for action-bolded or generic offers (never fabricates a topic)", () => {
    expect(
      resolveAffirmativeFollowUp([assistant("Want me to **refresh enrichment** if it looks stale?")])
    ).toBeNull();
    expect(
      resolveAffirmativeFollowUp([
        assistant("Want me to dig into a related IOC, technique, or threat actor from this research?"),
      ])
    ).toBeNull();
  });

  it("returns null when the last assistant turn was not an offer", () => {
    expect(
      resolveAffirmativeFollowUp([
        assistant("Want me to look up **arosscloud.com**?"),
        assistant("This address is a confirmed Lumma Stealer C2 node."),
      ])
    ).toBeNull();
  });
});
