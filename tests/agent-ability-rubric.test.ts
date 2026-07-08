import { describe, expect, it } from "vitest";
import {
  AGENT_ABILITIES_CAN,
  AGENT_ABILITIES_CANNOT,
  AGENT_CHAT_STARTER_PROMPTS,
  formatAgentAbilitiesReply,
  isAbilityInquiry,
  isAutonomousBriefRequest,
  isAutonomousVerdictRequest,
  isLiveWebResearchRequest,
} from "@/lib/agent/ability-rubric";

describe("agent ability rubric", () => {
  it("defines can, cannot, and starter prompts", () => {
    expect(AGENT_ABILITIES_CAN.length).toBeGreaterThanOrEqual(5);
    expect(AGENT_ABILITIES_CANNOT.some((a) => a.id === "no_autonomous_verdict")).toBe(true);
    expect(AGENT_CHAT_STARTER_PROMPTS).toContain("what can you help with?");
  });

  it("detects ability inquiries", () => {
    expect(isAbilityInquiry("what can you do")).toBe(true);
    expect(isAbilityInquiry("what can I do here")).toBe(false);
  });

  it("detects out-of-scope autonomous patterns", () => {
    expect(isAutonomousVerdictRequest("should I block this IP?")).toBe(true);
    expect(isLiveWebResearchRequest("google this domain")).toBe(true);
    expect(isAutonomousBriefRequest("write me a threat brief")).toBe(true);
  });

  it("formats a structured abilities reply", () => {
    const reply = formatAgentAbilitiesReply();
    expect(reply).toContain("**I can help you:**");
    expect(reply).toContain("**Research shortcuts:**");
    expect(reply).toContain("**I won't:**");
  });
});
