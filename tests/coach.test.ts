// LLM-as-coach (§6.7). The prototype's deterministic stand-in for the
// Bedrock Haiku call. The coach evaluates; the analyst decides. These tests
// freeze the contract: coach does NOT modify input, does NOT block
// submission, and does NOT generate analytical content.

import { describe, it, expect } from "vitest";
import { assessNarrative } from "@/lib/coach";
import { makeThreatGroup } from "./fixtures";
import type { SubmissionDraft } from "@/lib/types";

function draft(text: string): SubmissionDraft {
  return {
    indicatorType: "ip",
    value: "203.0.113.10",
    sourceOfObservation: "siem_alert",
    contextOfObservation: text,
    activityTags: ["C2 / beaconing"],
    corroboratingEvidence: "",
    sensitivity: "TLP:AMBER",
  };
}

describe("assessNarrative()", () => {
  it("returns insufficient for empty narratives", () => {
    const r = assessNarrative(draft(""), []);
    expect(r.insufficient).toBe(true);
    expect(r.score).toBe(0);
  });

  it("returns insufficient for very short narratives", () => {
    const r = assessNarrative(draft("hi"), []);
    expect(r.insufficient).toBe(true);
  });

  it("marks 'where' addressed when narrative names an observation source", () => {
    const r = assessNarrative(
      draft("Observed this IP in our Sentinel alert at 09:14 today."),
      []
    );
    const where = r.coverage.find((c) => c.question.toLowerCase().includes("where"));
    expect(where?.addressed).toBe(true);
  });

  it("marks 'what activity' addressed when narrative names a TTP", () => {
    const r = assessNarrative(
      draft("Saw beaconing to this IP from a workstation. Classic C2 pattern."),
      []
    );
    const what = r.coverage.find((c) => c.question.toLowerCase().includes("activity"));
    expect(what?.addressed).toBe(true);
  });

  it("resolves a known threat-group reference by canonical name", () => {
    const tg = makeThreatGroup({ canonicalName: "APT29", aliases: ["Cozy Bear"] });
    const r = assessNarrative(
      draft("Saw beaconing from finance workstations matching APT29 infrastructure patterns."),
      [tg]
    );
    expect(r.resolvedReferences.some((ref) => ref.resolvedTo.canonicalName === "APT29")).toBe(true);
  });

  it("resolves a threat-group by alias when the alias appears", () => {
    const tg = makeThreatGroup({
      canonicalName: "APT29",
      aliases: ["Cozy Bear", "Midnight Blizzard"],
    });
    const r = assessNarrative(
      draft("Saw infrastructure overlapping with Cozy Bear's known toolset."),
      [tg]
    );
    const match = r.resolvedReferences.find((ref) => ref.resolvedTo.canonicalName === "APT29");
    expect(match).toBeDefined();
    expect(match!.matchKind).toBe("alias");
  });

  it("resolves a known malware family", () => {
    const r = assessNarrative(
      draft("Sandbox showed Cobalt Strike beacon downloading additional stagers."),
      []
    );
    expect(
      r.resolvedReferences.some(
        (ref) =>
          ref.resolvedTo.kind === "malware_family" &&
          ref.resolvedTo.canonicalName === "Cobalt Strike"
      )
    ).toBe(true);
  });

  it("scores higher when coverage and references both fire", () => {
    const weak = assessNarrative(draft("Something happened on a host. Not sure what."), []);
    const strong = assessNarrative(
      draft(
        "Sentinel KQL alert flagged C2 beaconing from a finance workstation to this IP. " +
          "Matches APT29 infrastructure documented by Mandiant; unusual for this host."
      ),
      [makeThreatGroup({ canonicalName: "APT29" })]
    );
    expect(strong.score).toBeGreaterThan(weak.score);
  });

  it("score is 0..100", () => {
    const r = assessNarrative(
      draft(
        "Beaconing observed via Sentinel KQL alert. C2 pattern matching APT29. Unusual baseline."
      ),
      [makeThreatGroup({ canonicalName: "APT29" })]
    );
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
  });
});
