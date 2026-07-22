import { describe, expect, it } from "vitest";
import {
  assembleLookupAssociationWebReply,
  assembleLookupArticleWebReply,
  assembleLookupCveWebReply,
  assembleLookupPublicWebReply,
  analyzeLookupIndicator,
  buildLookupArticleWebSearchQuery,
  buildLookupAssociationWebSearchQuery,
  buildLookupAutoWebSearchQuery,
  buildLookupCveWebSearchQuery,
  buildLookupIndicatorWebSearchQuery,
  buildLookupPublicWebSearchQuery,
  formatLookupArticleDeliverIntro,
  formatLookupAssociationReply,
  isLookupArticleResearchQuestion,
  isLookupAssociationQuestion,
  isLookupAutoWebSearchQuestion,
  isLookupCveQuestion,
  isLookupIndicatorInquiry,
  isLookupInfrastructureQuestion,
  isLookupOpenResearchQuestion,
  isLookupPublicWebQuestion,
  formatLookupVendorClaimBreakdown,
  isLookupSourceListingQuestion,
  isLookupVerdictJudgmentQuestion,
} from "@/lib/agent/lookup-indicator-analysis";
import type { AgentLookupActiveSession } from "@/lib/agent/lookup-research-context";

const session: AgentLookupActiveSession = {
  sessionId: "ses_low_ip",
  value: "61.62.156.169",
  normalizedValue: "61.62.156.169",
  indicatorType: "ip",
  hasBrief: true,
  hasEnrichment: true,
  score: 15,
  severity: "low",
  vendorSourceCount: 3,
  evidenceCount: 5,
  activityClass: "unknown",
  tags: ["fixed-line-isp"],
  assessment: {
    headline: "IP 61.62.156.169 classified as unknown internet noise",
    summary:
      "Multiple vendors see scanning or background activity without corroborating malware infrastructure links.",
    verdictLine: "Low malicious confidence — treat as contextual signal, not a block list entry.",
    bullets: [
      "GreyNoise tags internet background noise on this address",
      "AbuseIPDB confidence remains low with no recent targeted abuse reports",
      "No malware family associations in VirusTotal community verdicts",
    ],
  },
  sourceAgreement: {
    supporting: 0,
    contradicting: 3,
    total: 3,
  },
};

describe("isLookupIndicatorInquiry", () => {
  it("detects tell-me-about indicator prompts", () => {
    expect(isLookupIndicatorInquiry("tell me about this indicator")).toBe(true);
    expect(isLookupIndicatorInquiry("what do you know about this")).toBe(true);
    expect(isLookupIndicatorInquiry("refresh enrichment")).toBe(false);
  });
});

describe("isLookupOpenResearchQuestion", () => {
  it("defaults questions to research mode", () => {
    expect(isLookupOpenResearchQuestion("what do we know about the ASN?")).toBe(true);
    expect(isLookupOpenResearchQuestion("reopen evil.example.com")).toBe(false);
  });
});

describe("isLookupPublicWebQuestion", () => {
  it("detects online sentiment questions", () => {
    expect(isLookupPublicWebQuestion("what do people online say about this indocator?")).toBe(true);
    expect(isLookupPublicWebQuestion("search the internet for reports on this")).toBe(true);
    expect(isLookupPublicWebQuestion("refresh enrichment")).toBe(false);
  });
});

describe("assembleLookupPublicWebReply", () => {
  it("puts open web before vendor snapshot", () => {
    const text = assembleLookupPublicWebReply(session);
    expect(text.indexOf("From the open web")).toBeLessThan(text.indexOf("configured vendors"));
    expect(text).toContain("outside this lookup session");
    expect(text).not.toContain("GreyNoise tags");
    expect(text).not.toContain("https://");
    expect(text).not.toMatch(/`[^`]+`/);
  });
});

describe("isLookupCveQuestion", () => {
  it("detects CVE questions without treating them as IOC association", () => {
    expect(isLookupCveQuestion("what CVEs are linked to this indicator?")).toBe(true);
    expect(isLookupAssociationQuestion("what CVEs are linked to this indicator?")).toBe(false);
  });
});

describe("isLookupAutoWebSearchQuestion", () => {
  it("does not auto-search for vendor-only indicator summaries", () => {
    expect(isLookupAutoWebSearchQuestion("tell me about this indicator")).toBe(false);
    expect(isLookupAutoWebSearchQuestion("should I consider this indicator malicious?")).toBe(false);
    expect(isLookupAutoWebSearchQuestion("what's the ASN and hosting provider for this?")).toBe(false);
  });

  it("auto-searches for public web, association, CVE, and article prompts", () => {
    expect(isLookupAutoWebSearchQuestion("what do people online say about this IP?")).toBe(true);
    expect(isLookupAutoWebSearchQuestion("have there been any indicators associated with this one?")).toBe(
      true
    );
    expect(isLookupAutoWebSearchQuestion("what CVEs are linked to this indicator?")).toBe(true);
    expect(isLookupAutoWebSearchQuestion("are there any articles tying this to APT29?")).toBe(true);
  });
});

describe("isLookupArticleResearchQuestion", () => {
  it("detects article and actor-report prompts", () => {
    expect(isLookupArticleResearchQuestion("are there any articles tying this to APT29?")).toBe(true);
    expect(
      isLookupArticleResearchQuestion("are there any documents or articles related to this indicator?")
    ).toBe(true);
    expect(isLookupArticleResearchQuestion("search the web for recent blog posts about this IP")).toBe(false);
  });
});

describe("isLookupInfrastructureQuestion", () => {
  it("detects ASN and hosting prompts", () => {
    expect(isLookupInfrastructureQuestion("what's the ASN and hosting provider for this?")).toBe(true);
  });
});

describe("isLookupAssociationQuestion", () => {
  it("detects related-indicator prompts", () => {
    expect(isLookupAssociationQuestion("are there any other indicators associated with this one?")).toBe(
      true
    );
    expect(
      isLookupAssociationQuestion("have there been any indicators associated with this one?")
    ).toBe(true);
    expect(isLookupAssociationQuestion("what is linked to this")).toBe(true);
  });

  it("does not treat conversational article follow-ups as IOC association", () => {
    expect(isLookupAssociationQuestion("any related articles?")).toBe(false);
    expect(isLookupAssociationQuestion("more reporting on this actor")).toBe(false);
    expect(
      isLookupAssociationQuestion("are there any documents or articles related to this indicator?")
    ).toBe(false);
  });
});

describe("assembleLookupAssociationWebReply", () => {
  it("leads with open-web association research", () => {
    const text = assembleLookupAssociationWebReply(session, {
      recentHistory: [{ sessionId: "other", normalizedValue: "evil.example.com" }],
    });
    expect(text).toContain("publicly associated");
    expect(text).toContain("From the open web");
    expect(text).toContain("evil.example.com");
    expect(text).not.toContain("https://");
  });
});

describe("assembleLookupCveWebReply", () => {
  it("frames CVE research without tenant graph claims", () => {
    const text = assembleLookupCveWebReply(session, "what CVEs are linked to this indicator?");
    expect(text).toContain("CVE");
    expect(text).not.toContain("tenant graph");
    expect(text).toContain("From the open web");
  });
});

describe("formatLookupArticleDeliverIntro", () => {
  it("leads with public reporting when articles are found", () => {
    const text = formatLookupArticleDeliverIntro(session, { hasSubstantiveArticles: true });
    expect(text).toContain("public reporting");
    expect(text).toContain("61.62.156.169");
    expect(text).toContain("unknown internet noise");
  });

  it("explains empty feed results without a searching preamble", () => {
    const text = formatLookupArticleDeliverIntro(session, { hasSubstantiveArticles: false });
    expect(text).toContain("didn't find curated");
    expect(text).not.toContain("Looking for");
  });
});

describe("assembleLookupArticleWebReply", () => {
  it("names actor context when present", () => {
    const text = assembleLookupArticleWebReply(session, "articles tying this to APT29");
    expect(text).toContain("APT29");
    expect(text).toContain("articles and public reporting");
  });
});

describe("formatLookupAssociationReply", () => {
  it("explains limits and points to external search", () => {
    const text = formatLookupAssociationReply(session, {
      recentHistory: [
        { sessionId: "other", normalizedValue: "evil.example.com" },
      ],
    });
    expect(text).toContain("publicly reported");
    expect(text).toContain("evil.example.com");
  });
});

describe("buildLookupAssociationWebSearchQuery", () => {
  it("targets related IOC research", () => {
    expect(buildLookupAssociationWebSearchQuery(session)).toContain("related IP");
    expect(buildLookupAssociationWebSearchQuery(session)).toContain("61.62.156.169");
  });
});

describe("buildLookupAutoWebSearchQuery", () => {
  it("uses association query for pivot questions", () => {
    const query = buildLookupAutoWebSearchQuery(session, "other indicators associated with this");
    expect(query).toContain("related IP");
  });

  it("uses CVE query for vulnerability questions", () => {
    const query = buildLookupAutoWebSearchQuery(session, "what CVEs are linked to this indicator?");
    expect(query).toContain("CVE");
  });

  it("uses article query for actor-report questions", () => {
    const query = buildLookupArticleWebSearchQuery(session, "articles tying this to APT29");
    expect(query).toContain("APT29");
    expect(query).toContain("61.62.156.169");
  });
});

describe("isLookupSourceListingQuestion", () => {
  it("detects concrete show-me-the-sources follow-ups", () => {
    expect(isLookupSourceListingQuestion("show me the sources")).toBe(true);
    expect(isLookupSourceListingQuestion("list the vendor claims")).toBe(true);
    expect(isLookupSourceListingQuestion("summarize the vendors")).toBe(true);
    expect(isLookupSourceListingQuestion("which vendors returned claims?")).toBe(true);
  });

  it("does not treat meta attribution questions as a listing request", () => {
    expect(isLookupSourceListingQuestion("do we give the sources in the assessment?")).toBe(false);
    expect(isLookupSourceListingQuestion("why is it source-agnostic?")).toBe(false);
    expect(isLookupSourceListingQuestion("what are the sources of APT29?")).toBe(false);
  });
});

describe("formatLookupVendorClaimBreakdown", () => {
  it("lists per-vendor claim summaries from enrichment", () => {
    const enriched: AgentLookupActiveSession = {
      ...session,
      enrichment: {
        indicatorType: "ip",
        indicatorValue: session.normalizedValue,
        sources: [
          {
            kind: "greynoise",
            displayName: "GreyNoise",
            vendor: "GreyNoise",
            status: "success",
            claims: [
              {
                externalId: "gn:1",
                indicatorType: "ip",
                indicatorValue: session.normalizedValue,
                claimType: "reputation_assertion",
                claimSummary: "GreyNoise: internet background noise",
                sourceConfidence: 0.9,
                observedAt: "",
                assertedAt: "",
                signal: "contradicting",
                hints: { isMassScanner: true },
              },
            ],
          },
        ],
        claims: [],
        filledClaimTypes: [],
        durationMs: 0,
      },
    };
    const text = formatLookupVendorClaimBreakdown(enriched);
    expect(text).toContain("Vendor claims on **61.62.156.169**");
    expect(text).toContain("**GreyNoise**");
    expect(text).toContain("internet background noise");
    expect(text).not.toContain("want me to summarize them here");
  });
});

describe("isLookupVerdictJudgmentQuestion", () => {
  it("detects maliciousness judgment prompts", () => {
    expect(isLookupVerdictJudgmentQuestion("should I consider this indicator malicious?")).toBe(true);
    expect(isLookupVerdictJudgmentQuestion("is it safe to ignore")).toBe(true);
  });
});

describe("analyzeLookupIndicator", () => {
  it("answers maliciousness questions with a direct judgment lead", () => {
    const text = analyzeLookupIndicator(session, {
      question: "should I consider this indicator malicious?",
    });
    expect(text).toContain("would **not** treat");
    expect(text).toContain("internet noise");
    expect(text).toContain("disagree");
  });

  it("writes assessment-style prose with score and source context", () => {
    const text = analyzeLookupIndicator(session);
    expect(text).toContain("61.62.156.169");
    expect(text).toContain("internet noise");
    expect(text).toContain("GreyNoise tags internet background noise");
    expect(text).toContain("15 / 1000");
    expect(text).toContain("disagree");
    expect(text).not.toContain("3 vendor sources returned claims");
  });

  it("appends a conditional-disposition clause when enrichment carries a grounded signal", () => {
    const enriched: AgentLookupActiveSession = {
      ...session,
      enrichment: {
        indicatorType: "ip",
        indicatorValue: session.normalizedValue,
        sources: [
          {
            kind: "abuse_ch",
            displayName: "abuse.ch",
            vendor: "abuse.ch",
            status: "success",
            claims: [
              {
                externalId: "abusech:threatfox:501",
                indicatorType: "ip",
                indicatorValue: session.normalizedValue,
                claimType: "malware_association",
                claimSummary: "ThreatFox: botnet_cc · Lumma Stealer (confidence 90%)",
                sourceConfidence: 0.9,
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
    };
    const text = analyzeLookupIndicator(enriched, {
      question: "should I consider this indicator malicious?",
    });
    expect(text).toContain("Where this matters most");
    expect(text).toContain("Lumma Stealer");
    expect(text).toContain("crypto wallets");
  });
});

describe("buildLookupIndicatorWebSearchQuery", () => {
  it("builds type-specific web queries", () => {
    expect(buildLookupIndicatorWebSearchQuery(session)).toContain("61.62.156.169");
    expect(buildLookupIndicatorWebSearchQuery(session)).toContain("reputation");
  });
});
