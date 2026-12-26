// The agent can both explain and create a bulk collection of indicators.

import { describe, expect, it } from "vitest";
import { parseLookupWorkflowIntent } from "@/lib/agent/lookup-workflow-intent";
import {
  isBulkCollectionHelpQuestion,
  bulkCollectionHelpReply,
} from "@/lib/agent/lookup-agent-rubric";
import type { AgentLookupResearchContext } from "@/lib/agent/lookup-research-context";

const research: AgentLookupResearchContext = {
  activeTabKind: "lookup",
  bulkValues: [],
  recentHistory: [],
};

describe("bulk-collection intent → create action", () => {
  it("builds a collection action from an explicit list of 3+ IOCs", () => {
    const actions = parseLookupWorkflowIntent(
      "create a collection with 1.1.1.1, evil.example.com, and 8.8.8.8",
      research
    );
    expect(actions).toHaveLength(1);
    expect(actions[0].kind).toBe("lookup_open_session");
    expect(actions[0].label).toMatch(/collection from 3 indicators/i);
    // Comma-joined value routes runLookup → runBulkLookup.
    expect(actions[0].payload.value.split(",").map((v) => v.trim())).toEqual([
      "1.1.1.1",
      "evil.example.com",
      "8.8.8.8",
    ]);
  });

  it("treats two IOCs as a collection only with an explicit bulk cue", () => {
    const withCue = parseLookupWorkflowIntent(
      "look these up together: 1.1.1.1 and evil.example.com",
      research
    );
    expect(withCue[0]?.label).toMatch(/collection from 2 indicators/i);

    const relational = parseLookupWorkflowIntent(
      "is 1.1.1.1 related to evil.example.com",
      research
    );
    expect(relational.every((a) => !/collection/i.test(a.label))).toBe(true);
  });

  it("does not hijack compare requests", () => {
    const actions = parseLookupWorkflowIntent(
      "compare 1.1.1.1 and evil.example.com",
      { ...research, recentHistory: [] }
    );
    expect(actions.every((a) => !/collection/i.test(a.label ?? ""))).toBe(true);
  });

  it("proposes a lookup for a valid IP but not for out-of-range octets", () => {
    const valid = parseLookupWorkflowIntent("look up 8.8.8.8", research);
    expect(valid[0]?.kind).toBe("lookup_open_session");
    expect(valid[0]?.payload.value).toBe("8.8.8.8");

    // 999.999.999.999 cannot be an IPv4 — the agent must not offer to enrich it.
    const invalid = parseLookupWorkflowIntent("look up 999.999.999.999", research);
    expect(invalid).toHaveLength(0);
  });
});

describe("bulk-collection how-to help", () => {
  it("recognizes how-to questions without specific IOCs", () => {
    expect(isBulkCollectionHelpQuestion("how do I create a bulk collection?")).toBe(true);
    expect(isBulkCollectionHelpQuestion("what is a collection")).toBe(true);
    expect(isBulkCollectionHelpQuestion("can you make a batch lookup")).toBe(true);
  });

  it("does not treat a normal research question as bulk help", () => {
    expect(isBulkCollectionHelpQuestion("is this IP malicious")).toBe(false);
    expect(isBulkCollectionHelpQuestion("what does this score mean")).toBe(false);
  });

  it("explains paste, upload, the 100 cap, and that results are not saved", () => {
    const reply = bulkCollectionHelpReply();
    expect(reply).toMatch(/comma/i);
    expect(reply).toMatch(/upload/i);
    expect(reply).toMatch(/100/);
    expect(reply).toMatch(/Analyst/);
    expect(reply).toMatch(/not saved/i);
  });
});
