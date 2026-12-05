import { describe, expect, it } from "vitest";
import {
  ensureTerminalPeriod,
  formatAgentBriefProse,
  speakAssessmentAsAgent,
} from "@/lib/indicator-brief-prose";

describe("ensureTerminalPeriod", () => {
  it("appends a period when the line has none", () => {
    expect(ensureTerminalPeriod("all reported activity blocked")).toBe(
      "all reported activity blocked."
    );
  });

  it("leaves existing sentence punctuation alone", () => {
    expect(ensureTerminalPeriod("Allow this host.")).toBe("Allow this host.");
    expect(ensureTerminalPeriod("Block this domain?")).toBe("Block this domain?");
    expect(ensureTerminalPeriod("Act now!")).toBe("Act now!");
  });

  it("does not double a trailing period", () => {
    expect(ensureTerminalPeriod("Already done.")).toBe("Already done.");
  });
});

describe("speakAssessmentAsAgent", () => {
  it("delivers the action as the assessment, not as a platform citation", () => {
    expect(
      speakAssessmentAsAgent(
        "Infrawatch internet scanner (GB/AS25369) — platform recommends allow; all reported activity blocked"
      )
    ).toBe(
      "Infrawatch internet scanner (GB/AS25369) — Allow; all reported activity blocked"
    );
  });

  it("strips 'the platform recommends' mid-sentence after an em dash", () => {
    expect(
      speakAssessmentAsAgent(
        "all recorded attempts were blocked or failed — the platform recommends allow at 88% confidence"
      )
    ).toBe("All recorded attempts were blocked or failed — Allow at 88% confidence");
  });
});

describe("formatAgentBriefProse", () => {
  it("ends headline and summary with a period and speaks as the agent", () => {
    const formatted = formatAgentBriefProse({
      headline:
        "Infrawatch internet scanner (GB/AS25369) — platform recommends allow; all reported activity blocked",
      summary:
        "GreyNoise classifies this as benign background noise. AbuseIPDB holds a 0% abuse-confidence score despite 3,370 reports, and all recorded attempts were blocked or failed — the platform recommends allow at 88% confidence. The minority malicious signal from 1 of 92 VirusTotal engines and OTX community pulse coverage warrants a conditional check: if this IP has appeared on any internet-facing asset generating outbound connections, that changes the read from noise",
      bullets: ["GreyNoise RIOT / benign"],
      sourceLinks: [],
    });

    expect(formatted.headline).toBe(
      "Infrawatch internet scanner (GB/AS25369) — Allow; all reported activity blocked."
    );
    expect(formatted.summary.endsWith(".")).toBe(true);
    expect(formatted.summary).not.toMatch(/platform recommends/i);
    expect(formatted.bullets[0]).toBe("GreyNoise RIOT / benign.");
  });
});
