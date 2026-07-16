import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildProposalFromRecommendation, proposalKindFor } from "@/lib/recommendation-to-proposal";
import {
  describeProposedAction,
  resolveDelegation,
  type DelegationPolicy,
} from "@/lib/supervised-autonomy";
import type { IndicatorRecommendation, RecommendationAction } from "@/lib/indicator-recommendation";
import { makeIndicator } from "./fixtures";
import type { Indicator, IndicatorType } from "@/lib/types";

const NOW = new Date("2026-07-15T00:00:00.000Z");

function rec(
  action: RecommendationAction,
  confidencePct: number,
  actionLabel: string,
  reason: string
): IndicatorRecommendation {
  return { action, actionLabel, confidencePct, reasons: [{ id: "r1", text: reason }], evidenceIds: [] };
}

function indicator(id: string, type: IndicatorType, value: string): Indicator {
  return makeIndicator({ id, type, value });
}

describe("buildProposalFromRecommendation (mapper)", () => {
  it("maps recommendation actions to the right concrete action kind", () => {
    expect(proposalKindFor("monitor", "ip")).toBe("add_watchlist");
    expect(proposalKindFor("block", "ip")).toBe("block_network");
    expect(proposalKindFor("block", "domain")).toBe("block_network");
    expect(proposalKindFor("block", "hash_sha256")).toBe("push_indicator");
    expect(proposalKindFor("allow", "ip")).toBeNull();
  });

  it("carries confidence and summary through, and proposes nothing for allow", () => {
    const ind = indicator("ind_1", "ip", "45.155.205.18");
    const p = buildProposalFromRecommendation(rec("block", 88, "Block this IP", "APT29 C2"), ind, NOW);
    expect(p).not.toBeNull();
    expect(p!.kind).toBe("block_network");
    expect(p!.summary).toBe("Block this IP");
    expect(p!.confidence).toBeCloseTo(0.88, 5);
    expect(p!.rationale).toContain("APT29");

    expect(buildProposalFromRecommendation(rec("allow", 10, "Allow this IP", "benign"), ind, NOW)).toBeNull();
  });
});

describe("supervised-autonomy walkthrough (real recommendations → next moves)", () => {
  // Operator has delegated everything to auto; the gate's guardrails decide what
  // actually runs. This is the whole point: delegate freely, guardrails hold.
  const policy: DelegationPolicy = {
    default: "propose",
    levels: { add_watchlist: "auto", block_network: "auto", push_indicator: "auto" },
  };

  const cases = [
    {
      ind: indicator("ind_apt29", "ip", "185.220.101.42"),
      rec: rec("block", 88, "Block this IP", "APT29 C2, observed in your environment."),
      destination: "Palo Alto",
    },
    {
      ind: indicator("ind_volt", "ip", "45.155.205.18"),
      rec: rec("monitor", 59, "Monitor this IP", "Volt Typhoon staging; conflicting benign classifications."),
      destination: undefined,
    },
    {
      ind: indicator("ind_ta505", "hash_sha256", "84c82835a5d21bbcf75a61709d5ab7f0"),
      rec: rec("block", 86, "Block this hash", "TA505 malware distribution."),
      destination: "CrowdStrike",
    },
    {
      ind: indicator("ind_phish", "domain", "login-acme-sso.example"),
      rec: rec("monitor", 84, "Monitor this domain", "Look-alike domain, no sightings yet."),
      destination: undefined,
    },
  ];

  it("runs each recommendation through map → gate → transparency, deterministically", () => {
    const rows = cases.map(({ ind, rec: recommendation, destination }) => {
      const proposal = buildProposalFromRecommendation(recommendation, ind, NOW);
      expect(proposal).not.toBeNull();
      const decision = resolveDelegation({ proposal: proposal!, policy });
      const view = describeProposedAction({
        proposal: proposal!,
        decision,
        targetLabel: ind.value,
        destination,
      });
      return {
        indicator: ind.value.length > 20 ? ind.value.slice(0, 18) + "…" : ind.value,
        recommendation: `${recommendation.actionLabel} · ${recommendation.confidencePct}%`,
        action: view.action,
        effect: view.effect,
        disposition: decision.disposition,
        status: view.statusLabel,
        reason: decision.reason,
      };
    });

    writeFileSync("/tmp/autonomy-walkthrough.json", JSON.stringify(rows, null, 2));

    // Checked in case order (deterministic):
    // 0) high-blast block → held for the human despite auto-delegation (safety spine)
    expect(rows[0]!.disposition).toBe("propose");
    // 1) low-confidence monitor → brought to you (below the auto threshold)
    expect(rows[1]!.disposition).toBe("propose");
    // 2) confident hash push, delegated → handled automatically
    expect(rows[2]!.disposition).toBe("auto");
    // 3) confident, low-blast monitor, delegated → handled automatically
    expect(rows[3]!.disposition).toBe("auto");
  });
});
