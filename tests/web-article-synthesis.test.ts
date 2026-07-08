import { describe, expect, it } from "vitest";
import {
  formatWebArticlesDeterministic,
  isSearchHubArticleCitation,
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

    expect(prose).toContain("public reporting surfaced");
    expect(prose).toContain("CISA · Ransomware advisory");
    expect(prose).toContain("backup controls");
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

    expect(prose).toContain("didn't find matching articles");
    expect(prose).toContain("31.14.254.80");
  });
});
