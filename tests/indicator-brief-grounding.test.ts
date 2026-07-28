import { describe, expect, it } from "vitest";
import { checkBriefGrounding } from "../lib/indicator-brief-grounding";
import type {
  IndicatorAgentBrief,
  IndicatorBriefToolContext,
} from "../lib/indicator-brief-types";
import type { VendorEnrichmentBriefFact } from "../lib/vendor-enrichment-brief";

// Minimal tool context carrying a VirusTotal vendor fact (prefix stripped, as the
// real fact builder emits it) for the grounding check to recover truth from.
function ctx(vtFact?: Partial<VendorEnrichmentBriefFact>): IndicatorBriefToolContext {
  const vendorEnrichmentFacts: VendorEnrichmentBriefFact[] = vtFact
    ? [
        {
          vendor: "VirusTotal",
          kind: "virustotal",
          status: "success",
          summary: "30 malicious · 8 suspicious · 21 harmless (59 engines)",
          details: [],
          ...vtFact,
        },
      ]
    : [];
  return {
    indicator: {
      id: "ind_1",
      type: "hash_sha256",
      value: "a".repeat(64),
      state: "provisional",
      activityClass: "unknown",
      internalObservation: false,
      tags: [],
    },
    platform: {
      narrativeSummary: "",
      verdictLine: "",
      scoreReasoning: [],
      recommendation: { action: "investigate", actionLabel: "Investigate", confidencePct: 60, reasons: [] },
      platformLinks: [],
      suggestedActions: [],
    },
    externalToolFacts: [],
    vendorEnrichmentFacts,
    sourceLinks: [],
    agentTools: {} as IndicatorBriefToolContext["agentTools"],
  };
}

function brief(partial: Partial<IndicatorAgentBrief>): IndicatorAgentBrief {
  return {
    headline: "Malicious hash",
    summary: "Assessment.",
    bullets: ["VirusTotal: 30 of 59 engines flag malicious, 8 suspicious"],
    sourceLinks: [],
    ...partial,
  };
}

describe("checkBriefGrounding — inflation bug class", () => {
  it("fails a summary that relabels malicious+suspicious as the malicious count", () => {
    // Real record: 30 malicious, 8 suspicious. Summary claims 38 malicious.
    const result = checkBriefGrounding(
      brief({
        summary: "VirusTotal shows 38 of 59 engines flagging this as malicious — act now.",
        bullets: ["VirusTotal: 30 malicious, 8 suspicious of 59 engines"],
      }),
      ctx({})
    );
    expect(result.grounded).toBe(false);
    expect(result.violations.join(" ")).toMatch(/38 malicious/);
  });

  it("fails a summary that invents a corroboration count no bullet carries", () => {
    // "4 OTX pulses" cited as corroboration; no bullet mentions 4 pulses.
    const result = checkBriefGrounding(
      brief({
        summary: "Corroborated by 4 OTX pulses naming this indicator.",
        bullets: ["VirusTotal: 30 malicious of 59 engines"],
      }),
      ctx({})
    );
    expect(result.grounded).toBe(false);
    expect(result.violations.join(" ")).toMatch(/"4"/);
  });

  it("passes a summary whose counts match the bullets and VirusTotal truth", () => {
    const result = checkBriefGrounding(
      brief({
        summary: "30 of 59 engines flag this hash malicious; recommend blocking.",
        bullets: [
          "VirusTotal: 30 of 59 engines flag malicious, 8 suspicious",
          "Hatching Triage detonation: malicious behavior observed",
        ],
      }),
      ctx({})
    );
    expect(result.grounded).toBe(true);
    expect(result.violations).toEqual([]);
  });

  it("does not flag a percentage as a malicious count", () => {
    const result = checkBriefGrounding(
      brief({
        summary: "51% malicious consensus across the panel.",
        bullets: ["VirusTotal: 30 of 59 engines flag malicious"],
      }),
      ctx({})
    );
    // 51 is a ratio, not a count claim; and no detection-number phrasing to ground.
    expect(result.grounded).toBe(true);
  });

  it("passes when VirusTotal evidence is absent (nothing to over-claim against)", () => {
    const result = checkBriefGrounding(
      brief({
        summary: "No vendor consensus; treat as unproven.",
        bullets: ["No external reputation data returned"],
      }),
      ctx()
    );
    expect(result.grounded).toBe(true);
  });
});
