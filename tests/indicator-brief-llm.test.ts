import { afterEach, describe, expect, it, vi } from "vitest";
import { generateIndicatorBriefWithAzure, parseAgentBriefPayload } from "@/lib/indicator-brief-llm";
import type { IndicatorBriefToolContext } from "@/lib/indicator-brief-types";
import type { VendorEnrichmentBriefFact } from "@/lib/vendor-enrichment-brief";

const { completeForTask } = vi.hoisted(() => ({ completeForTask: vi.fn() }));

vi.mock("@/lib/ai/model-gateway", () => ({
  completeForTask: (...args: unknown[]) => completeForTask(...args),
}));
vi.mock("@/lib/server/azure-openai", () => ({
  isAzureOpenAiConfigured: () => true,
}));

describe("parseAgentBriefPayload", () => {
  const links = [
    { name: "VirusTotal", href: "https://www.virustotal.com/gui/ip-address/1.2.3.4" },
  ];

  it("parses valid LLM JSON into a brief", () => {
    const brief = parseAgentBriefPayload(
      {
        headline: "Monitor this IP — clean vendor signals",
        summary:
          "No malicious detections from external sources. Hosted in RU on cloud infrastructure.",
        bullets: [
          "No abuse reports in AbuseIPDB.",
          "Platform recommends monitor before blocking.",
        ],
      },
      links
    );

    expect(brief?.headline).toBe("Monitor this IP — Clean vendor signals.");
    expect(brief?.summary.endsWith(".")).toBe(true);
    expect(brief?.bullets).toHaveLength(2);
    expect(brief?.bullets[1]).toBe("Monitor before blocking.");
    expect(brief?.sourceLinks).toEqual(links);
  });

  it("rejects payload without bullets", () => {
    expect(
      parseAgentBriefPayload(
        { headline: "Test", summary: "Summary only.", bullets: [] },
        links
      )
    ).toBeNull();
  });
});

// A tool context carrying the VirusTotal truth (30 malicious of 59 engines) the
// grounding gate recovers from — the same fixture shape the grounding test uses.
function briefCtx(): IndicatorBriefToolContext {
  const vendorEnrichmentFacts: VendorEnrichmentBriefFact[] = [
    {
      vendor: "VirusTotal",
      kind: "virustotal",
      status: "success",
      summary: "30 malicious · 8 suspicious · 21 harmless (59 engines)",
      details: [],
    },
  ];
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
      recommendation: {
        action: "investigate",
        actionLabel: "Investigate",
        confidencePct: 60,
        reasons: [],
      },
      platformLinks: [],
      suggestedActions: [],
    },
    externalToolFacts: [],
    vendorEnrichmentFacts,
    sourceLinks: [],
    agentTools: {} as IndicatorBriefToolContext["agentTools"],
  };
}

// Draft that inflates malicious+suspicious into the malicious count — the exact
// grounding-rejection shape ("38 malicious" while VT reports 30). Used to make the
// first synthesis attempt fail so the retry path is exercised.
const UNGROUNDED_DRAFT = JSON.stringify({
  headline: "Malicious hash",
  summary: "VirusTotal shows 38 of 59 engines flagging this as malicious — act now.",
  bullets: ["VirusTotal: 30 malicious, 8 suspicious of 59 engines"],
});
const GROUNDED_DRAFT = JSON.stringify({
  headline: "Malicious hash",
  summary: "30 of 59 engines flag this hash malicious; recommend blocking.",
  bullets: ["VirusTotal: 30 of 59 engines flag malicious, 8 suspicious"],
});

describe("generateIndicatorBriefWithAzure — grounding retry", () => {
  afterEach(() => {
    completeForTask.mockReset();
  });

  it("retries once and returns the grounded brief after a rejected first draft", async () => {
    completeForTask
      .mockResolvedValueOnce({ content: UNGROUNDED_DRAFT })
      .mockResolvedValueOnce({ content: GROUNDED_DRAFT });

    const brief = await generateIndicatorBriefWithAzure(briefCtx());

    expect(completeForTask).toHaveBeenCalledTimes(2);
    expect(brief).not.toBeNull();
    expect(brief?.summary).toMatch(/30 of 59/);
  });

  it("returns null after exhausting retries when every draft fails grounding", async () => {
    completeForTask
      .mockResolvedValueOnce({ content: UNGROUNDED_DRAFT })
      .mockResolvedValueOnce({ content: UNGROUNDED_DRAFT });

    const brief = await generateIndicatorBriefWithAzure(briefCtx());

    expect(completeForTask).toHaveBeenCalledTimes(2);
    expect(brief).toBeNull();
  });

  it("does not retry when the first draft is already grounded", async () => {
    completeForTask.mockResolvedValueOnce({ content: GROUNDED_DRAFT });

    const brief = await generateIndicatorBriefWithAzure(briefCtx());

    expect(completeForTask).toHaveBeenCalledTimes(1);
    expect(brief).not.toBeNull();
  });

  it("retries after a thrown Azure error and returns the next grounded draft", async () => {
    completeForTask
      .mockRejectedValueOnce(new Error("Azure OpenAI 400: temperature is not supported"))
      .mockResolvedValueOnce({ content: GROUNDED_DRAFT });

    const brief = await generateIndicatorBriefWithAzure(briefCtx());

    expect(completeForTask).toHaveBeenCalledTimes(2);
    expect(brief).not.toBeNull();
  });

  it("feeds the rejected draft and its violations into the corrective retry", async () => {
    completeForTask
      .mockResolvedValueOnce({ content: UNGROUNDED_DRAFT })
      .mockResolvedValueOnce({ content: GROUNDED_DRAFT });

    await generateIndicatorBriefWithAzure(briefCtx());

    // The retry (second call) must carry the rejected draft echoed back as an
    // assistant turn plus a corrective user turn naming the violation — a blind
    // re-draw would just re-send the original two messages.
    const retryMessages = completeForTask.mock.calls[1][0].messages as Array<{
      role: string;
      content: string;
    }>;
    const assistantEcho = retryMessages.find((m) => m.role === "assistant");
    const corrective = retryMessages.filter((m) => m.role === "user").at(-1);
    expect(assistantEcho?.content).toBe(UNGROUNDED_DRAFT);
    expect(corrective?.content).toMatch(/rejected/i);
    expect(corrective?.content).toMatch(/30 malicious/); // VT's real figure from the violation
  });
});
