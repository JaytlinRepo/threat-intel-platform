import { describe, expect, it } from "vitest";
import {
  augmentResearchBundle,
  hasPlatformResearchAnswer,
} from "@/lib/agent/research-tools/augment-research-bundle";

describe("augmentResearchBundle", () => {
  it("backfills mitre_technique_lookup when the planner only ran web search", () => {
    const bundle = augmentResearchBundle(
      "t1560",
      { tools: [], claims: [] },
      { question: "t1560", surface: "analyst_ide" }
    );

    expect(bundle.tools.some((tool) => tool.toolId === "mitre_technique_lookup")).toBe(true);
    expect(bundle.claims.some((claim) => claim.id === "technique_T1560")).toBe(true);
  });
});

describe("hasPlatformResearchAnswer", () => {
  it("is true when MITRE technique claims answer a bare technique ID", () => {
    const bundle = augmentResearchBundle(
      "t1560",
      { tools: [], claims: [] },
      { question: "t1560", surface: "analyst_ide" }
    );
    expect(hasPlatformResearchAnswer("t1560", bundle)).toBe(true);
  });

  it("is false when only web citations would answer a technique ID", () => {
    expect(
      hasPlatformResearchAnswer("t1560", {
        tools: [],
        claims: [],
      })
    ).toBe(false);
  });
});
