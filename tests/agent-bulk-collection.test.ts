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
  activeSession: null,
  compare: null,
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

  it("explains both ways to build one and the plan requirement", () => {
    const reply = bulkCollectionHelpReply();
    expect(reply).toMatch(/comma/i);
    expect(reply).toMatch(/Collections/);
    expect(reply).toMatch(/Pro or Max/);
  });
});
