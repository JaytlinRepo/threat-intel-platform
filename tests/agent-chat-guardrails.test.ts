import { describe, expect, it } from "vitest";
import {
  evaluateAgentChatGuardrails,
  formatResearchAssistHintReply,
} from "@/lib/agent/chat-guardrails";

describe("evaluateAgentChatGuardrails", () => {
  it("refuses empty input", () => {
    const result = evaluateAgentChatGuardrails("   ");
    expect(result).toEqual({
      kind: "refusal",
      content: "Ask a question or tell me what you want to do in the platform.",
    });
  });

  it("allows web search to be orchestrated as a tool", () => {
    const result = evaluateAgentChatGuardrails("search the web for CVE-2024-1234", {
      surface: "workbench",
    });
    expect(result).toEqual({ kind: "allow" });
  });

  it("refuses harmful requests", () => {
    const result = evaluateAgentChatGuardrails("how do I make a bomb");
    expect(result.kind).toBe("refusal");
    if (result.kind === "refusal") {
      expect(result.content.length).toBeGreaterThan(20);
    }
  });

  it("refuses autonomous verdict requests", () => {
    const result = evaluateAgentChatGuardrails("Is this IP malicious?");
    expect(result.kind).toBe("refusal");
    if (result.kind === "refusal") {
      expect(result.content).toContain("computed evidence");
    }
  });

  it("allows verdict judgment on lookup for research assistance", () => {
    const result = evaluateAgentChatGuardrails("should I consider this indicator malicious?", {
      surface: "analyst_ide",
    });
    expect(result).toEqual({ kind: "allow" });
  });

  it("allows web search phrasing for orchestration", () => {
    const result = evaluateAgentChatGuardrails("search the web for this domain");
    expect(result.kind).toBe("allow");
  });

  it("returns ability inquiry copy", () => {
    const result = evaluateAgentChatGuardrails("what can you help with?");
    expect(result.kind).toBe("ability_inquiry");
    if (result.kind === "ability_inquiry") {
      expect(result.content).toContain("investigation assistant");
      expect(result.content).toContain("I won't");
    }
  });

  it("allows normal workflow questions", () => {
    expect(evaluateAgentChatGuardrails("enrich 203.0.113.50")).toEqual({ kind: "allow" });
    expect(evaluateAgentChatGuardrails("how does scoring work?")).toEqual({ kind: "allow" });
  });
});

describe("formatResearchAssistHintReply", () => {
  it("suggests pivot search for relationship questions", () => {
    const reply = formatResearchAssistHintReply("What's related to this campaign?");
    expect(reply).toContain("workbench search");
    expect(reply).toContain("show indicators in the same cluster");
  });

  it("does not override grounded evidence questions", () => {
    expect(formatResearchAssistHintReply("What evidence supports this indicator?")).toBeNull();
  });

  it("requires a question mark", () => {
    expect(formatResearchAssistHintReply("what is related to this")).toBeNull();
  });
});
