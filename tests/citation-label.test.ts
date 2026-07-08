import { describe, expect, it } from "vitest";
import { citationBubbleLabel } from "@/lib/agent/citation-label";

describe("citationBubbleLabel", () => {
  it("prefers source name when title leads with an IP", () => {
    expect(citationBubbleLabel("31.14.254.80 · VT relations graph")).toBe("VT relations graph");
    expect(citationBubbleLabel("31.14.254.80 · AlienVault OTX")).toBe("AlienVault OTX");
    expect(citationBubbleLabel("31.14.254.80 · GreyNoise visualizer")).toBe("GreyNoise visualizer");
  });

  it("keeps non-IOC left segments", () => {
    expect(citationBubbleLabel("DuckDuckGo · open web")).toBe("DuckDuckGo");
    expect(citationBubbleLabel("CISA KEV catalog")).toBe("CISA KEV catalog");
  });
});
