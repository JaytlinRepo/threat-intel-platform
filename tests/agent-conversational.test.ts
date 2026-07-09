// Small-talk handling — greetings/thanks/farewells answer in kind instead of
// falling through the routing waterfall into a session summary.

import { describe, expect, it } from "vitest";
import { detectSmallTalk, formatSmallTalkReply } from "@/lib/agent/conversational";
import { evaluateAgentChatGuardrails } from "@/lib/agent/chat-guardrails";

describe("detectSmallTalk", () => {
  it("classifies greetings, thanks, declines, how-are-you, and farewells", () => {
    expect(detectSmallTalk("hello")).toBe("greeting");
    expect(detectSmallTalk("Hey!")).toBe("greeting");
    expect(detectSmallTalk("good morning")).toBe("greeting");
    expect(detectSmallTalk("thanks")).toBe("thanks");
    expect(detectSmallTalk("no thank you")).toBe("decline");
    expect(detectSmallTalk("no thanks")).toBe("decline");
    expect(detectSmallTalk("how are you?")).toBe("how_are_you");
    expect(detectSmallTalk("bye")).toBe("farewell");
  });

  it("does not swallow real questions that open with a greeting word", () => {
    expect(detectSmallTalk("hi, can you look up 8.8.8.8 and tell me who owns it")).toBeNull();
    expect(detectSmallTalk("what is APT29")).toBeNull();
    expect(detectSmallTalk("is this IP malicious")).toBeNull();
  });
});

describe("formatSmallTalkReply", () => {
  it("offers lookup-shaped next steps on the analyst surface", () => {
    const reply = formatSmallTalkReply("greeting", "analyst_ide");
    expect(reply.toLowerCase()).toMatch(/ip, domain, url, or hash/);
    expect(reply).not.toContain("undefined");
  });

  it("offers workbench-shaped next steps on the platform surface", () => {
    const reply = formatSmallTalkReply("greeting", "workbench");
    expect(reply.length).toBeGreaterThan(0);
  });
});

describe("evaluateAgentChatGuardrails — small talk", () => {
  it("returns a small_talk verdict for a bare greeting", () => {
    const result = evaluateAgentChatGuardrails("hello", { surface: "analyst_ide" });
    expect(result.kind).toBe("small_talk");
    if (result.kind === "small_talk") {
      expect(result.content).toMatch(/threat-intel research assistant/i);
    }
  });

  it("returns a small_talk verdict for a polite decline", () => {
    const result = evaluateAgentChatGuardrails("no thank you", { surface: "analyst_ide" });
    expect(result.kind).toBe("small_talk");
    if (result.kind === "small_talk") {
      expect(result.content).toMatch(/understood/i);
      expect(result.content).not.toMatch(/want me to keep going/i);
    }
  });

  it("still routes real research questions through as allow", () => {
    const result = evaluateAgentChatGuardrails("what do we know about Volt Typhoon", {
      surface: "analyst_ide",
    });
    expect(result.kind).toBe("allow");
  });
});
