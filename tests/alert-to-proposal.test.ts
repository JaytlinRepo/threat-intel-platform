import { describe, it, expect } from "vitest";
import {
  buildProposalFromAlert,
  proposalKindForAlert,
} from "@/lib/recommendation-to-proposal";
import {
  resolveDelegation,
  describeProposedAction,
  DEFAULT_DELEGATION_POLICY,
  isConsequential,
  actionTraits,
} from "@/lib/supervised-autonomy";
import type { IntelligenceAlert } from "@/lib/alerts/intelligence-alert";

function alert(overrides: Partial<IntelligenceAlert>): IntelligenceAlert {
  return {
    id: "alert_ind_1",
    indicatorId: "ind_1",
    indicatorValue: "45.155.205.233",
    indicatorType: "ip",
    kind: "escalate",
    severity: "critical",
    relevance: 82,
    headline: "C2 — 45.155.205.233",
    reasons: ["Observed in your environment.", "Threat score 930 / 1000."],
    recommendedAction: "Block this IP",
    recommendedActionKind: "block",
    recommendationConfidence: 0.88,
    ...overrides,
  };
}

describe("proposalKindForAlert", () => {
  it("routes a network-blockable block to the firewall", () => {
    expect(proposalKindForAlert("block", "ip")).toBe("block_network");
    expect(proposalKindForAlert("block", "domain")).toBe("block_network");
    expect(proposalKindForAlert("block", "url")).toBe("block_network");
  });

  it("routes a hash/email block to the controls push, not the firewall", () => {
    expect(proposalKindForAlert("block", "hash_sha256")).toBe("push_indicator");
    expect(proposalKindForAlert("block", "email")).toBe("push_indicator");
  });

  it("maps investigate to opening a case, never an enforcement push", () => {
    expect(proposalKindForAlert("investigate", "ip")).toBe("open_case");
    expect(proposalKindForAlert("investigate", "hash_sha256")).toBe("open_case");
  });

  it("proposes nothing for a monitor/unknown verb", () => {
    expect(proposalKindForAlert("monitor", "ip")).toBeNull();
    expect(proposalKindForAlert("deprioritize", "ip")).toBeNull();
  });
});

describe("buildProposalFromAlert", () => {
  it("carries confidence, target, and rationale from the alert", () => {
    const p = buildProposalFromAlert(alert({}));
    expect(p).not.toBeNull();
    expect(p!.kind).toBe("block_network");
    expect(p!.indicatorId).toBe("ind_1");
    expect(p!.confidence).toBeCloseTo(0.88);
    expect(p!.summary).toBe("Block this IP");
    expect(p!.rationale).toContain("Observed in your environment.");
  });

  it("treats absent confidence as neutral rather than crashing", () => {
    const p = buildProposalFromAlert(alert({ recommendationConfidence: undefined }));
    expect(p!.confidence).toBe(0.5);
  });

  it("returns null when the alert doesn't map to an action", () => {
    expect(buildProposalFromAlert(alert({ recommendedActionKind: "monitor" }))).toBeNull();
  });
});

describe("safety spine on inbox proposals", () => {
  it("keeps a firewall block as an approval — never auto — even if fully delegated", () => {
    const p = buildProposalFromAlert(alert({}))!;
    // A firewall block is high blast radius → consequential → always propose.
    expect(isConsequential(actionTraits(p.kind))).toBe(true);
    const decision = resolveDelegation({
      proposal: p,
      policy: { default: "auto", levels: {} },
    });
    expect(decision.disposition).toBe("propose");
    expect(decision.awaitingApproval).toBe(true);
  });

  it("describes the concrete move with target, effect, and reversibility", () => {
    const p = buildProposalFromAlert(alert({}))!;
    const desc = describeProposedAction({
      proposal: p,
      decision: resolveDelegation({ proposal: p, policy: DEFAULT_DELEGATION_POLICY }),
      targetLabel: "45.155.205.233",
    });
    expect(desc.action).toBe("Block 45.155.205.233 at the firewall");
    expect(desc.effect).toContain("Reversible, high impact.");
    expect(desc.statusLabel).toBe("Ready to run — needs your approval");
  });
});
