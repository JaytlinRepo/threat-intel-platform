import { describe, expect, it } from "vitest";
import {
  appendResearchPivotOffer,
  extractResearchPivotHints,
  formatResearchPivotOffer,
} from "@/lib/agent/research-pivot-offer";

describe("extractResearchPivotHints", () => {
  it("pulls associated IOC peers ahead of the active session value", () => {
    const hints = extractResearchPivotHints({
      question: "any related indicators?",
      excludeIoc: "61.62.156.169",
      claims: [
        {
          id: "associated_ioc_0",
          source: "virustotal_passive_dns",
          fact: "`cdn.example.net` (domain) · 2026-03-01",
        },
      ],
    });

    expect(hints[0]?.kind).toBe("ioc");
    expect(hints[0]?.label).toBe("cdn.example.net");
  });

  it("extracts techniques and threat actors from claim text", () => {
    const hints = extractResearchPivotHints({
      question: "what is this?",
      claims: [
        {
          id: "brief_1",
          source: "public_reporting",
          fact: "**Scattered Spider** uses **T1566.002** in public reporting.",
        },
      ],
    });

    expect(hints.some((hint) => hint.label === "T1566.002")).toBe(true);
    expect(hints.some((hint) => hint.label === "Scattered Spider")).toBe(true);
  });
});

describe("formatResearchPivotOffer", () => {
  it("asks about two concrete pivots when available", () => {
    const offer = formatResearchPivotOffer([
      { kind: "ioc", label: "cdn.example.net", prompt: "look up cdn.example.net" },
      { kind: "technique", label: "T1566.002", prompt: "explain T1566.002" },
    ]);

    expect(offer).toContain("cdn.example.net");
    expect(offer).toContain("T1566.002");
    expect(offer).toMatch(/\?$/);
  });
});

describe("appendResearchPivotOffer", () => {
  it("does not duplicate an existing closing question", () => {
    const text = appendResearchPivotOffer("Summary here.\n\nWant me to dig into **APT29** next?", {
      question: "tell me about actors",
      claims: [
        {
          id: "tg_apt29",
          source: "tenant_threat_group",
          fact: "**APT29** is an espionage group.",
        },
      ],
    });

    expect(text).toContain("Want me to dig into **APT29** next?");
    expect((text.match(/Want me to/g) ?? []).length).toBe(1);
  });
});
