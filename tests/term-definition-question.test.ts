import { describe, expect, it } from "vitest";
import { buildLookupAnalystWebSearchQuery, formatLookupStandaloneAnalystOpener } from "@/lib/agent/lookup-analyst-research";
import { formatWebArticlesDeterministic } from "@/lib/agent/web-article-synthesis";
import {
  buildTermDefinitionWebSearchQuery,
  extractTermFromDefinitionQuestion,
  isLookupTermDefinitionQuestion,
  resolveTermFromConversation,
} from "@/lib/agent/term-definition-question";
import type { AgentMessage } from "@/lib/agent/types";

describe("term definition questions", () => {
  it("extracts the term from what-is questions", () => {
    expect(extractTermFromDefinitionQuestion("what is a cloud session token?")).toBe(
      "cloud session token"
    );
    expect(extractTermFromDefinitionQuestion("what does OAuth refresh token mean")).toBe(
      "OAuth refresh token"
    );
  });

  it("does not treat threat actors or techniques as generic term definitions", () => {
    expect(isLookupTermDefinitionQuestion("what is APT29")).toBe(false);
    expect(isLookupTermDefinitionQuestion("what is T1560")).toBe(false);
  });

  it("builds definition-focused web queries", () => {
    expect(buildTermDefinitionWebSearchQuery("cloud session token")).toBe(
      "cloud session token cybersecurity definition meaning"
    );
  });

  it("uses definition queries instead of threat-report framing", () => {
    const query = buildLookupAnalystWebSearchQuery("what is a cloud session token?");
    expect(query).toContain("definition");
    expect(query).not.toContain("threat intelligence report");
  });

  it("uses a definition opener instead of threat-report framing", () => {
    const opener = formatLookupStandaloneAnalystOpener("what is a cloud session token?");
    expect(opener).toContain("cloud session token");
    expect(opener).toContain("means");
    expect(opener).not.toContain("open threat reporting");
  });

  it("resolves deictic follow-ups from the prior assistant reply", () => {
    const messages: AgentMessage[] = [
      {
        id: "msg_1",
        role: "assistant",
        content:
          "Adversaries may steal a **cloud session token** to move laterally without MFA.",
        mode: "agent",
        at: "2026-07-09T00:00:00.000Z",
      },
    ];

    expect(resolveTermFromConversation(messages)).toBe("cloud session token");
    expect(isLookupTermDefinitionQuestion("what does that mean?", messages)).toBe(true);
  });

  it("does not invent textbook definitions when excerpts are empty", () => {
    const prose = formatWebArticlesDeterministic({
      question: "what is a cloud session token?",
      citations: [],
    });

    expect(prose).toContain("cloud session token");
    expect(prose).not.toMatch(/general threat-intelligence knowledge/i);
    expect(prose).toMatch(/targeted search/i);
  });
});
