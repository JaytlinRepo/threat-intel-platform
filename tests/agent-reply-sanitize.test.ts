import { describe, expect, it } from "vitest";
import { sanitizeAgentReplyProse } from "@/lib/agent/agent-reply-sanitize";

describe("sanitizeAgentReplyProse", () => {
  it("removes manual Intelligence tab and compare instructions", () => {
    const cleaned = sanitizeAgentReplyProse(
      [
        "APT29 is an espionage group.",
        "Open the Intelligence tab for the full vendor breakdown across your configured feeds, or Compare this group's infrastructure against any related indicators already in your platform.",
      ].join("\n\n")
    );

    expect(cleaned).toContain("APT29");
    expect(cleaned).not.toContain("Intelligence tab");
    expect(cleaned).not.toContain("Compare this group");
  });
});
