import { describe, expect, it } from "vitest";
import {
  ACTION_TRAITS,
  DEFAULT_DELEGATION_POLICY,
  actionTraits,
  describeProposedAction,
  isConsequential,
  resolveDelegation,
  type ActionKind,
  type ActionProposal,
  type DelegationLevel,
} from "@/lib/supervised-autonomy";

function proposal(kind: ActionKind, confidence = 0.9): ActionProposal {
  return {
    id: "p1",
    indicatorId: "ind_1",
    kind,
    summary: "",
    rationale: "",
    confidence,
    recommendedAt: "2026-07-15T00:00:00.000Z",
  };
}

function policy(levels: Partial<Record<ActionKind, DelegationLevel>>) {
  return { default: "propose" as DelegationLevel, levels };
}

describe("isConsequential", () => {
  it("flags irreversible or high-blast-radius actions", () => {
    expect(isConsequential(actionTraits("create_ticket"))).toBe(false);
    expect(isConsequential(actionTraits("block_network"))).toBe(true); // high blast
    expect(isConsequential(actionTraits("takedown_request"))).toBe(true); // irreversible
  });
});

describe("resolveDelegation", () => {
  it("runs a delegated, reversible, low-blast action automatically", () => {
    const d = resolveDelegation({
      proposal: proposal("create_ticket", 0.9),
      policy: policy({ create_ticket: "auto" }),
    });
    expect(d.disposition).toBe("auto");
    expect(d.awaitingApproval).toBe(false);
  });

  it("holds a consequential action for the human even when delegated to auto", () => {
    for (const kind of ["block_network", "isolate_host", "takedown_request"] as const) {
      const d = resolveDelegation({
        proposal: proposal(kind, 0.99),
        policy: policy({ [kind]: "auto" }),
      });
      expect(d.disposition).toBe("propose");
      expect(d.awaitingApproval).toBe(true);
      expect(d.reason).toMatch(/carries weight/i);
    }
  });

  it("brings an auto action to you when confidence is below the threshold", () => {
    const d = resolveDelegation({
      proposal: proposal("create_ticket", 0.5),
      policy: policy({ create_ticket: "auto" }),
    });
    expect(d.disposition).toBe("propose");
    expect(d.reason).toMatch(/below your auto threshold/i);
  });

  it("honors the confidence threshold boundary", () => {
    const at = resolveDelegation({
      proposal: proposal("create_ticket", 0.75),
      policy: policy({ create_ticket: "auto" }),
      params: { autoConfidenceThreshold: 0.75 },
    });
    const below = resolveDelegation({
      proposal: proposal("create_ticket", 0.74),
      policy: policy({ create_ticket: "auto" }),
      params: { autoConfidenceThreshold: 0.75 },
    });
    expect(at.disposition).toBe("auto");
    expect(below.disposition).toBe("propose");
  });

  it("notify means inform only — no approval waiting", () => {
    const d = resolveDelegation({
      proposal: proposal("create_ticket"),
      policy: policy({ create_ticket: "notify" }),
    });
    expect(d.disposition).toBe("notify");
    expect(d.awaitingApproval).toBe(false);
  });

  it("defaults to bringing the move for approval (conservative start)", () => {
    const d = resolveDelegation({
      proposal: proposal("enrich"),
      policy: DEFAULT_DELEGATION_POLICY,
    });
    expect(d.disposition).toBe("propose");
    expect(d.awaitingApproval).toBe(true);
  });

  it("every action kind has traits", () => {
    for (const kind of Object.keys(ACTION_TRAITS) as ActionKind[]) {
      expect(actionTraits(kind).label.length).toBeGreaterThan(0);
    }
  });
});

describe("describeProposedAction (transparency)", () => {
  function describe_(kind: ActionKind, level: DelegationLevel, extra?: { destination?: string; confidence?: number }) {
    const p = proposal(kind, extra?.confidence ?? 0.9);
    const decision = resolveDelegation({ proposal: p, policy: policy({ [kind]: level }) });
    return describeProposedAction({
      proposal: p,
      decision,
      targetLabel: "45.155.205.233",
      destination: extra?.destination,
    });
  }

  it("states the action and the effect in plain language", () => {
    const d = describe_("block_network", "auto"); // consequential → held for approval
    expect(d.action).toBe("Block 45.155.205.233 at the firewall");
    expect(d.effect).toMatch(/block rule/i);
    expect(d.effect).toMatch(/Reversible, high impact\./);
    expect(d.status).toBe("awaiting-approval");
    expect(d.statusLabel).toMatch(/needs your approval/i);
  });

  it("names the destination when known, and marks handled actions", () => {
    const d = describe_("create_ticket", "auto", { destination: "ServiceNow" });
    expect(d.action).toBe("Create a ticket for 45.155.205.233");
    expect(d.effect).toBe("Opens a ticket in ServiceNow. Reversible.");
    expect(d.status).toBe("handled");
    expect(d.statusLabel).toBe("Handled automatically");
  });

  it("flags irreversible actions honestly", () => {
    const d = describe_("takedown_request", "auto");
    expect(d.effect).toMatch(/Not reversible\./);
    expect(d.status).toBe("awaiting-approval"); // irreversible never auto
  });

  it("notify reads as informational, no action taken", () => {
    const d = describe_("add_watchlist", "notify");
    expect(d.status).toBe("for-awareness");
    expect(d.statusLabel).toMatch(/no action taken/i);
  });

  it("falls back to the indicator id when no target label is given", () => {
    const p = proposal("tag");
    const decision = resolveDelegation({ proposal: p, policy: DEFAULT_DELEGATION_POLICY });
    const d = describeProposedAction({ proposal: p, decision });
    expect(d.action).toContain("ind_1");
  });
});
