import { describe, expect, it } from "vitest";
import {
  buildWebArticleSynthesisInput,
  formatWebArticlesDeterministic,
  isSearchHubArticleCitation,
  looksLikeMarketingBoilerplate,
  partitionArticleWebCitations,
} from "@/lib/agent/web-article-synthesis";

describe("partitionArticleWebCitations", () => {
  it("separates search hubs from substantive article hits", () => {
    const { substantive, hubs } = partitionArticleWebCitations([
      {
        title: "Krebs on Security · Ransomware wave",
        url: "https://krebsonsecurity.com/example",
        snippet: "Finance sector targeted by ransomware operators.",
      },
      {
        title: "DuckDuckGo · open web",
        url: "https://duckduckgo.com/?q=ransomware",
      },
    ]);

    expect(substantive).toHaveLength(1);
    expect(hubs).toHaveLength(1);
    expect(isSearchHubArticleCitation(hubs[0]!)).toBe(true);
  });
});

describe("formatWebArticlesDeterministic", () => {
  it("summarizes substantive article excerpts as bullets", () => {
    const prose = formatWebArticlesDeterministic({
      question: "any articles on ransomware?",
      citations: [
        {
          title: "CISA · Ransomware advisory",
          url: "https://www.cisa.gov/example",
          snippet: "Agencies should review backup controls and MFA coverage.",
        },
      ],
    });

    expect(prose).toContain("I found one public reference");
    expect(prose).toContain("backup controls");
    expect(prose).not.toContain("Top excerpt");
  });

  it("explains when only search hubs are available", () => {
    const prose = formatWebArticlesDeterministic({
      question: "articles on 31.14.254.80?",
      indicatorValue: "31.14.254.80",
      citations: [
        {
          title: "Google · threat reports",
          url: "https://www.google.com/search?q=31.14.254.80",
        },
      ],
    });

    expect(prose).toContain("didn't find curated");
    expect(prose).toContain("31.14.254.80");
  });

  it("does not echo vendor marketing copy as if it were reporting", () => {
    const prose = formatWebArticlesDeterministic({
      question: "phishing trends",
      topicLabel: "phishing",
      citations: [
        {
          title: "Phishing Threats 2026 | Acme",
          url: "https://acme.example/phishing",
          snippet:
            "Combines expert insight with intelligent automation — removing the risk from compliance, keeping you aligned in real time, and audit-ready. The Trusted Security Testing Platform.",
        },
      ],
    });

    expect(prose).not.toContain("intelligent automation");
    expect(prose).toContain("marketing pages");
    // Link is still offered, just not summarized as an answer.
    expect(prose).toContain("citation links below");
  });

  it("prefers a substantive excerpt over an earlier marketing one", () => {
    const prose = formatWebArticlesDeterministic({
      question: "phishing trends",
      topicLabel: "phishing",
      citations: [
        {
          title: "Vendor landing page",
          url: "https://acme.example/phishing",
          snippet: "Request a demo of our best-in-class platform. Get started today.",
        },
        {
          title: "Unit 42 · Phishing report",
          url: "https://unit42.example/phishing",
          snippet:
            "Attackers increasingly abuse OAuth device-code flows to bypass MFA in credential-phishing campaigns.",
        },
      ],
    });

    expect(prose).toContain("OAuth device-code");
    expect(prose).not.toContain("Request a demo");
  });
});

describe("looksLikeMarketingBoilerplate", () => {
  it("flags CTA / site-chrome copy on a single strong hit", () => {
    expect(looksLikeMarketingBoilerplate("Request a demo today.")).toBe(true);
    expect(looksLikeMarketingBoilerplate("Start your free trial now")).toBe(true);
    expect(looksLikeMarketingBoilerplate("© 2026 Acme. All rights reserved.")).toBe(true);
    expect(looksLikeMarketingBoilerplate("The Trusted Security Testing Platform")).toBe(true);
  });

  it("needs two soft tells, so a real article with one buzzword passes", () => {
    expect(
      looksLikeMarketingBoilerplate("The malware uses a real-time C2 channel over HTTPS.")
    ).toBe(false);
    expect(
      looksLikeMarketingBoilerplate("Seamless, world-class detection across the estate")
    ).toBe(true);
  });

  it("blanks marketing excerpts in the Azure synthesis input but keeps the link", () => {
    const json = buildWebArticleSynthesisInput([
      {
        title: "Acme phishing platform",
        url: "https://acme.example/phishing",
        snippet: "Get started with our audit-ready platform. Contact sales.",
      },
    ]);
    const parsed = JSON.parse(json) as Array<{ url: string; excerpt: string }>;
    expect(parsed[0]!.url).toBe("https://acme.example/phishing");
    expect(parsed[0]!.excerpt).toBe("");
  });
});
