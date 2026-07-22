import { describe, expect, it } from "vitest";
import { buildAgentPageContext } from "@/lib/agent/context";
import { evaluateAgentChatGuardrails } from "@/lib/agent/chat-guardrails";
import { buildLookupAgentReply } from "@/lib/agent/lookup-respond";
import {
  buildLookupAgentSuggestions,
  formatSuggestionIocValue,
  lookupSuggestionHeadline,
} from "@/lib/agent/lookup-suggestions";
import { isLookupEnvironmentQuestion } from "@/lib/agent/lookup-agent-rubric";
import type { AgentLookupResearchContext } from "@/lib/agent/lookup-research-context";

const lookupContext = buildAgentPageContext({
  pathname: "/lookup",
  searchParams: new URLSearchParams("session=ses_1"),
});

const research: AgentLookupResearchContext = {
  activeTabKind: "lookup",
  activeSession: {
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
    assessment: {
      headline: "203.0.113.50 shows elevated scanning and C2-adjacent signals",
      summary: "Vendor claims align on suspicious scanning with recent reputation hits.",
      verdictLine: "Treat as elevated concern pending your environment context.",
      bullets: ["Multiple vendors report malicious resolution history"],
    },
    sourceAgreement: { supporting: 2, contradicting: 0, total: 2 },
  },
  bulkValues: [],
  recentHistory: [
    {
      sessionId: "ses_1",
      value: "203.0.113.50",
      normalizedValue: "203.0.113.50",
      indicatorType: "ip",
    },
    {
      sessionId: "ses_2",
      value: "evil.example.com",
      normalizedValue: "evil.example.com",
      indicatorType: "domain",
    },
  ],
};

const enrichedResearch: AgentLookupResearchContext = {
  ...research,
  activeSession: {
    ...research.activeSession!,
    enrichment: {
      indicatorType: "ip",
      indicatorValue: "203.0.113.50",
      sources: [
        {
          kind: "abuseipdb",
          displayName: "AbuseIPDB",
          vendor: "abuseipdb",
          status: "success",
          claims: [
            {
              externalId: "abuseipdb:check:1",
              indicatorType: "ip",
              indicatorValue: "203.0.113.50",
              claimType: "reputation_assertion",
              claimSummary: "AbuseIPDB reputation",
              sourceConfidence: 0.8,
              observedAt: "",
              assertedAt: "",
              signal: "supporting",
              hints: {},
            },
          ],
        },
        {
          kind: "virustotal",
          displayName: "VirusTotal",
          vendor: "virustotal",
          status: "success",
          claims: [
            {
              externalId: "virustotal:report:1",
              indicatorType: "ip",
              indicatorValue: "203.0.113.50",
              claimType: "reputation_assertion",
              claimSummary: "VirusTotal reputation",
              sourceConfidence: 0.7,
              observedAt: "",
              assertedAt: "",
              signal: "supporting",
              hints: {},
            },
          ],
        },
      ],
      claims: [],
      filledClaimTypes: [],
      durationMs: 0,
    },
  },
};

describe("lookup agent rubric", () => {
  it("detects enterprise environmental queries", () => {
    expect(isLookupEnvironmentQuestion("high severity indicators last 7 days")).toBe(true);
    expect(isLookupEnvironmentQuestion("show me all indicators")).toBe(true);
    expect(isLookupEnvironmentQuestion("refresh enrichment on this lookup")).toBe(false);
  });

  it("redirects questions about the user's own inventory", () => {
    expect(isLookupEnvironmentQuestion("what did we see in the last 7 days")).toBe(true);
    expect(isLookupEnvironmentQuestion("my indicators from the last 30 days")).toBe(true);
    expect(isLookupEnvironmentQuestion("show me our critical alerts")).toBe(true);
    expect(isLookupEnvironmentQuestion("do I have any malicious domains")).toBe(true);
  });

  it("answers general threat-landscape questions instead of refusing", () => {
    // A time window alone is a landscape question, not an inventory query.
    expect(
      isLookupEnvironmentQuestion("what ransomware campaigns have been most active in the last 30 days?")
    ).toBe(false);
    expect(isLookupEnvironmentQuestion("which APT groups were active last month?")).toBe(false);
    expect(isLookupEnvironmentQuestion("what were the most critical CVEs in the past week?")).toBe(false);
    expect(isLookupEnvironmentQuestion("what malware families are trending right now?")).toBe(false);

    const landscape = evaluateAgentChatGuardrails(
      "what ransomware campaigns have been most active in the last 30 days?",
      { surface: "analyst_ide" }
    );
    expect(landscape).toEqual({ kind: "allow" });
  });

  it("does not treat association questions as enterprise inventory", () => {
    expect(
      isLookupEnvironmentQuestion("have there been any indicators associated with this one?")
    ).toBe(false);
    const result = evaluateAgentChatGuardrails(
      "have there been any indicators associated with this one?",
      { surface: "analyst_ide" }
    );
    expect(result).toEqual({ kind: "allow" });
  });

  it("redirects environmental queries on lookup surface", () => {
    const result = evaluateAgentChatGuardrails("show me all indicators last 7 days", {
      surface: "analyst_ide",
    });
    expect(result.kind).toBe("refusal");
    if (result.kind === "refusal") {
      expect(result.content).toContain("researched");
    }
  });

  it("returns lookup ability copy", () => {
    const result = evaluateAgentChatGuardrails("what can you help with?", {
      surface: "analyst_ide",
    });
    expect(result.kind).toBe("ability_inquiry");
    if (result.kind === "ability_inquiry") {
      expect(result.content).toContain("Lookup research assistant");
      expect(result.content).toContain("search external sources");
    }
  });
});

describe("buildLookupAgentSuggestions", () => {
  it("suggests refresh, score help, and compare with history", () => {
    const suggestions = buildLookupAgentSuggestions({ context: lookupContext, research });
    const prompts = suggestions.map((entry) => entry.prompt);
    expect(prompts).toContain("refresh enrichment on this lookup");
    expect(prompts).toContain("compare 203.0.113.50 and evil.example.com");
    expect(prompts).toContain("search the web for 203.0.113.50 threat intel");
  });

  it("truncates long hash values in reopen chip labels", () => {
    const hash =
      "8cbd47119356081e70fc023d3ac78af560651e7932636adeca7bec9deadbeef";
    const suggestions = buildLookupAgentSuggestions({
      context: lookupContext,
      research: {
        activeTabKind: null,
        bulkValues: [],
        recentHistory: [
          {
            sessionId: "hash-session",
            normalizedValue: hash,
            value: hash,
            indicatorType: "hash_sha256",
          },
        ],
      },
    });
    const reopen = suggestions.find((entry) => entry.id === "reopen_hash-session");
    expect(reopen?.label).toBe(`Reopen ${formatSuggestionIocValue(hash)}`);
    expect(reopen?.label.length).toBeLessThan(40);
    expect(reopen?.prompt).toBe(`reopen ${hash}`);
  });
});

const historyOnlyResearch: AgentLookupResearchContext = {
  activeTabKind: null,
  bulkValues: [],
  recentHistory: research.recentHistory,
};

describe("buildLookupAgentReply", () => {
  it("describes the active lookup session with assessment-style analysis", () => {
    const reply = buildLookupAgentReply({
      question: "what am I looking at?",
      context: lookupContext,
      research,
    });
    expect(reply.content).toContain("203.0.113.50");
    expect(reply.content).toContain("elevated scanning");
    expect(reply.content).toContain("720 / 1000");
  });

  it("discloses the exact vendors used and cites them for a source-attribution question", () => {
    const reply = buildLookupAgentReply({
      question: "do we give the sources in the assessment?",
      context: lookupContext,
      research: enrichedResearch,
    });
    expect(reply.content).toContain("source-agnostic");
    expect(reply.content).toContain("AbuseIPDB");
    expect(reply.content).toContain("VirusTotal");
    expect(reply.citations?.some((c) => c.origin === "vendor")).toBe(true);
    expect(reply.citations?.some((c) => c.title.includes("AbuseIPDB"))).toBe(true);
  });

  it("surfaces the per-vendor claim breakdown and cites sources on a listing follow-up", () => {
    const reply = buildLookupAgentReply({
      question: "show me the sources",
      context: lookupContext,
      research: enrichedResearch,
    });
    expect(reply.content).toContain("Vendor claims on **203.0.113.50**");
    expect(reply.content).toContain("**AbuseIPDB**");
    expect(reply.content).toContain("AbuseIPDB reputation");
    expect(reply.content).toContain("**VirusTotal**");
    expect(reply.content).not.toContain("want me to summarize them here");
    expect(reply.citations?.length ?? 0).toBeGreaterThan(0);
  });

  it("answers public web questions with web-first framing", () => {
    const reply = buildLookupAgentReply({
      question: "what do people online say about this indicator?",
      context: lookupContext,
      research,
    });
    expect(reply.content).toContain("Searching public sources");
    expect(reply.content).not.toContain("stands out");
  });

  it("answers association questions with external search framing", () => {
    const reply = buildLookupAgentReply({
      question: "are there any other indicators associated with this one?",
      context: lookupContext,
      research,
    });
    expect(reply.content).toContain("publicly reported");
    expect(reply.content).not.toContain("lookup panel holds source resources");
    expect(reply.content).not.toContain("Lookup only includes");
  });

  it("does not refuse association questions that mention any indicators", () => {
    const reply = buildLookupAgentReply({
      question: "have there been any indicators associated with this one?",
      context: lookupContext,
      research,
    });
    expect(reply.content).not.toContain("Lookup only includes");
    expect(reply.content).toContain("publicly reported");
  });

  it("answers CVE questions without association framing", () => {
    const reply = buildLookupAgentReply({
      question: "what CVEs are linked to this indicator?",
      context: lookupContext,
      research,
    });
    expect(reply.content).toContain("CVE");
    expect(reply.content).not.toContain("publicly associated");
    expect(reply.content).not.toContain("relationship graph");
  });

  it("answers ASN questions with infrastructure guidance not full verdict dump", () => {
    const reply = buildLookupAgentReply({
      question: "what's the ASN and hosting provider for this?",
      context: lookupContext,
      research,
    });
    expect(reply.content).toContain("ASN");
    expect(reply.content).toMatch(/Want me to/i);
    expect(reply.content).not.toContain("elevated scanning");
  });

  it("researches open-ended topic questions on the active IOC", () => {
    const reply = buildLookupAgentReply({
      question: "what do we know about the ASN for this?",
      context: lookupContext,
      research,
    });
    expect(reply.content).toContain("infrastructure context");
    expect(reply.content).toContain("203.0.113.50");
  });

  it("answers maliciousness judgment with assessment analysis", () => {
    const reply = buildLookupAgentReply({
      question: "should I consider this indicator malicious?",
      context: lookupContext,
      research,
    });
    expect(reply.content).toContain("elevated concern");
    expect(reply.content).toContain("elevated scanning");
    expect(reply.content).not.toContain("lookup panel holds source resources");
  });

  it("answers tell-me-about with assessment narrative", () => {
    const reply = buildLookupAgentReply({
      question: "tell me about this indicator",
      context: lookupContext,
      research,
    });
    expect(reply.content).toContain("stands out");
    expect(reply.content).toContain("Vendor claims align");
    expect(reply.content).not.toContain("lookup panel holds source resources");
  });

  it("explains score with evidence context", () => {
    const reply = buildLookupAgentReply({
      question: "what does this score mean?",
      context: lookupContext,
      research,
    });
    expect(reply.content).toContain("computed from evidence");
    expect(reply.content).toContain("1000");
  });

  it("proposes refresh enrichment with narrative framing", () => {
    const reply = buildLookupAgentReply({
      question: "refresh enrichment on this lookup",
      context: lookupContext,
      research,
    });
    expect(reply.proposedActions?.[0]?.kind).toBe("lookup_refresh");
    expect(reply.content).toContain("vendor sources");
  });

  it("starts a new lookup when the IOC is not in history", () => {
    const reply = buildLookupAgentReply({
      question: "lookup 31.14.254.80",
      context: lookupContext,
      research: historyOnlyResearch,
    });
    expect(reply.proposedActions?.[0]).toMatchObject({
      kind: "lookup_open_session",
      payload: { value: "31.14.254.80" },
    });
    expect(reply.content).toContain("**look up 31.14.254.80**");
    expect(reply.content).not.toContain("Look up something new in the search bar");
  });

  it("accepts a bare 'yes' against the assistant's prior lookup pivot offer", () => {
    // Regression: the agent offered "Want me to look up **arosscloud.com**…?",
    // the user replied "yes", and the agent said "nothing concrete came through".
    // A bare affirmative must resolve to the offered action, not a smalltalk ack.
    const reply = buildLookupAgentReply({
      question: "yes",
      context: lookupContext,
      research: historyOnlyResearch,
      messages: [
        {
          id: "u1",
          role: "user",
          content: "who runs the PTR domain?",
          mode: "agent",
          at: "",
        },
        {
          id: "a1",
          role: "assistant",
          content:
            "The PTR resolves to arosscloud.com. Want me to look up **arosscloud.com** to see whether other IPs in that block share similar botnet_cc classifications?",
          mode: "agent",
          at: "",
        },
      ],
    });
    expect(reply.proposedActions?.[0]).toMatchObject({
      kind: "lookup_open_session",
      payload: { value: "arosscloud.com" },
    });
    expect(reply.content).toContain("**look up arosscloud.com**");
  });

  it("asks which one (no action) when the prior offer named two distinct IOCs", () => {
    // When "yes" is ambiguous — the agent offered A or B — it should do a quick
    // ask before acting, not silently pick the first.
    const reply = buildLookupAgentReply({
      question: "yes",
      context: lookupContext,
      research: historyOnlyResearch,
      messages: [
        {
          id: "a1",
          role: "assistant",
          content: "Want me to look into **1.2.3.4** or **5.6.7.8** next?",
          mode: "agent",
          at: "",
        },
      ],
    });
    expect(reply.proposedActions).toBeUndefined();
    expect(reply.content).toContain("**1.2.3.4**");
    expect(reply.content).toContain("**5.6.7.8**");
  });
});

describe("lookupSuggestionHeadline", () => {
  it("names the active IOC", () => {
    expect(lookupSuggestionHeadline(lookupContext, research)).toContain("203.0.113.50");
  });
});

describe("tenant-environment awareness is enterprise-only", () => {
  const tenantEnvironment = {
    indicators: [
      {
        id: "ind_001",
        type: "ip" as const,
        value: "185.220.101.42",
        state: "published" as const,
        activityClass: "c2" as const,
        internalObservation: true,
        internalBypassed: true,
        threatGroupIds: ["tg_apt29"],
        tags: ["beacon"],
      },
    ],
    threatGroups: [{ id: "tg_apt29", canonicalName: "APT29", aliases: ["Cozy Bear"] }],
  };
  const enterpriseContext = buildAgentPageContext({
    pathname: "/research",
    searchParams: new URLSearchParams(),
  });
  const question = "what can you tell me about 185.220.101.42?";

  it("enterprise_lookup surfaces environment context for an in-tenant IOC", () => {
    expect(enterpriseContext.surface).toBe("enterprise_lookup");
    const reply = buildLookupAgentReply({
      question,
      context: enterpriseContext,
      research: historyOnlyResearch,
      environment: tenantEnvironment,
    });
    expect(reply.content).toMatch(/is in your environment/);
    expect(reply.content).toMatch(/APT29/);
  });

  it("analyst_ide (standalone Lookup) NEVER surfaces tenant environment, even if handed one", () => {
    expect(lookupContext.surface).toBe("analyst_ide");
    const reply = buildLookupAgentReply({
      question,
      context: lookupContext,
      research: historyOnlyResearch,
      environment: tenantEnvironment,
    });
    expect(reply.content).not.toMatch(/is in your environment/);
    expect(reply.content).not.toMatch(/observed in your own telemetry/);
  });
});
