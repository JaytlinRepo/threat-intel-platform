import { describe, expect, it } from "vitest";
import { evaluateRule } from "@/lib/ir-match";
import type { Indicator, IRMatchRule } from "@/lib/types";

const indicator: Indicator = {
  id: "ind_test",
  type: "ip",
  value: "1.2.3.4",
  state: "published",
  createdAt: new Date().toISOString(),
  submittedBy: "u_test",
  sensitivity: "TLP:AMBER",
  activityClass: "c2",
  tags: [],
  threatGroupIds: [],
  campaignIds: [],
  internalObservation: false,
  isMassScanner: false,
};

describe("kev_linked IR condition", () => {
  it("matches when indicator has KEV-linked CVE signal", () => {
    const rule: IRMatchRule = {
      combinator: "AND",
      conditions: [{ kind: "kev_linked" }],
    };
    expect(
      evaluateRule(rule, indicator, {
        indicatorCveLinks: [
          {
            id: "link_test",
            indicatorId: "ind_test",
            cveId: "CVE-2024-3400",
            relationshipType: "post_exploitation",
            source: "analyst",
            linkedAt: new Date().toISOString(),
            confidence: 0.9,
          },
        ],
        vulnerabilities: [],
        evidence: [],
      })
    ).toBe(true);
  });
});
