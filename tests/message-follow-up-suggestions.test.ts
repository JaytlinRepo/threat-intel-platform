import { describe, expect, it } from "vitest";
import { buildLookupAgentSuggestions } from "@/lib/agent/lookup-suggestions";
import { extractMessageFollowUpSuggestions } from "@/lib/agent/message-follow-up-suggestions";
import { buildAgentPageContext } from "@/lib/agent/context";

const lookupContext = buildAgentPageContext({
  pathname: "/lookup",
  searchParams: new URLSearchParams(),
});

const assistantWithDeepDives = `**T1560** — Archive Collected Data (Collection).

• Adversaries compress or encrypt collected data before exfiltration.

Want me to run a focused web research pass on **T1560** tradecraft — including which threat actors and ransomware groups most commonly abuse archiving utilities, associated sub-techniques, and recent campaign examples — or would you prefer I look into **Nokia.com**'s 2025 threat intelligence report to see if it covers data staging behaviors?

Want me to look up **Nokia.com** from what turned up here?`;

describe("extractMessageFollowUpSuggestions", () => {
  it("extracts deep-dive offers from the assistant closing", () => {
    const suggestions = extractMessageFollowUpSuggestions(assistantWithDeepDives);

    expect(suggestions.length).toBeGreaterThanOrEqual(2);
    expect(suggestions.some((row) => row.label.includes("T1560"))).toBe(true);
    expect(suggestions.some((row) => row.label.toLowerCase().includes("nokia"))).toBe(true);
    expect(suggestions.every((row) => row.prompt.length > 0)).toBe(true);
  });

  it("splits compound or-clauses into separate chips", () => {
    const suggestions = extractMessageFollowUpSuggestions(
      "Want me to look into **APT29** or **T1566.002** next?"
    );

    expect(suggestions).toHaveLength(2);
    expect(suggestions[0]?.label).toContain("APT29");
    expect(suggestions[1]?.label).toContain("T1566.002");
  });

  it("fans out multiple bold entities in one offer into separate chips", () => {
    const suggestions = extractMessageFollowUpSuggestions(
      "Want me to break down **T1539** and how **APT29** uses it in recent campaigns?"
    );

    expect(suggestions).toHaveLength(2);
    expect(suggestions.map((row) => row.label)).toEqual(["T1539", "APT29"]);
    expect(suggestions[0]?.prompt).toBe("explain T1539");
    expect(suggestions[1]?.prompt).toBe("tell me about APT29");
  });
});

describe("buildLookupAgentSuggestions follow-ups", () => {
  it("prefers assistant deep-dive offers over reopen history chips", () => {
    const suggestions = buildLookupAgentSuggestions({
      context: lookupContext,
      research: {
        activeTabKind: null,
        bulkValues: [],
        recentHistory: [
          {
            sessionId: "ses_1",
            value: "185.220.101.42",
            normalizedValue: "185.220.101.42",
            indicatorType: "ip",
          },
          {
            sessionId: "ses_2",
            value: "196.251.85.193",
            normalizedValue: "196.251.85.193",
            indicatorType: "ip",
          },
        ],
      },
      lastAssistantMessage: assistantWithDeepDives,
    });

    expect(suggestions.some((row) => row.id.startsWith("followup_"))).toBe(true);
    expect(suggestions.some((row) => row.label.startsWith("Reopen"))).toBe(false);
    expect(suggestions.some((row) => row.label.includes("T1560"))).toBe(true);
  });
});
