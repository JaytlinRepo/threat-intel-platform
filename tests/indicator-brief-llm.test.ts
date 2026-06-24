import { describe, expect, it } from "vitest";
import { parseAgentBriefPayload } from "@/lib/indicator-brief-llm";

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

    expect(brief?.headline).toContain("Monitor");
    expect(brief?.bullets).toHaveLength(2);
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
