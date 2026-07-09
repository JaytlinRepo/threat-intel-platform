import { describe, expect, it } from "vitest";
import { createTranslator } from "@/lib/i18n/translate";
import { translatedLookupSuggestionHeadline } from "@/lib/i18n/lookup-headlines";
import type { AgentPageContext } from "@/lib/agent/types";

describe("createTranslator", () => {
  it("resolves nested keys with interpolation", () => {
    const t = createTranslator("en");
    expect(t("account.usageError", { message: "timeout" })).toBe(
      "Couldn't load your plan and usage: timeout"
    );
  });

  it("falls back to English for missing keys in secondary locales", () => {
    const t = createTranslator("es");
    expect(t("account.title")).toBe("Cuenta");
    expect(t("nonexistent.key")).toBe("nonexistent.key");
  });

  it("translates Spanish shell labels", () => {
    const t = createTranslator("es");
    expect(t("shell.agentPanel.open")).toBe("Abrir agente de investigación");
  });
});

describe("translatedLookupSuggestionHeadline", () => {
  const context: AgentPageContext = {
    surface: "analyst_ide",
    pathname: "/lookup",
    locationLabel: "Lookup",
    narrative: "Lookup workspace",
    overlayStack: [],
    summary: "Lookup workspace",
  };

  it("localizes active session headline", () => {
    const t = createTranslator("fr");
    const headline = translatedLookupSuggestionHeadline(t, context, {
      activeTabKind: "lookup",
      activeSession: {
        sessionId: "s1",
        value: "8.8.8.8",
        normalizedValue: "8.8.8.8",
        indicatorType: "ip",
        hasBrief: false,
        hasEnrichment: false,
        vendorSourceCount: 0,
        evidenceCount: 0,
        score: 42,
      },
      bulkValues: [],
      recentHistory: [],
    });
    expect(headline).toContain("8.8.8.8");
    expect(headline).toContain("Recherche de");
  });
});
