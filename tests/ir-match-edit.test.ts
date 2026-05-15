// updateIRMatchRule store-action contracts.
//
// The Phase 3 admin editor calls this action to persist edited IR match rules.
// The action must update the IR + emit an audit entry + survive missing-IR
// inputs without crashing.

import { describe, it, expect, beforeEach } from "vitest";
import { useStore } from "@/lib/store";
import type { IRMatchRule } from "@/lib/types";

// Reset Zustand state per test by re-importing the seed defaults from the
// store's own initializer. We snapshot then restore intelligenceRequirements
// and audit so tests stay independent.
const snapshot = {
  intelligenceRequirements: useStore.getState().intelligenceRequirements,
  audit: useStore.getState().audit,
};

beforeEach(() => {
  useStore.setState({
    intelligenceRequirements: snapshot.intelligenceRequirements.map((ir) => ({ ...ir })),
    audit: snapshot.audit.map((a) => ({ ...a })),
  });
});

const newRule: IRMatchRule = {
  combinator: "AND",
  conditions: [
    { kind: "threat_group_in", values: ["tg_apt29"] },
    { kind: "activity_class_in", values: ["c2"] },
  ],
};

describe("updateIRMatchRule", () => {
  it("replaces the match rule on the named IR", () => {
    useStore.getState().updateIRMatchRule("ir_apt_targeting_us", newRule);
    const ir = useStore
      .getState()
      .intelligenceRequirements.find((x) => x.id === "ir_apt_targeting_us");
    expect(ir?.matchRule).toEqual(newRule);
  });

  it("leaves other IRs untouched", () => {
    const before = useStore
      .getState()
      .intelligenceRequirements.find((x) => x.id === "ir_ransomware_initial_access");
    useStore.getState().updateIRMatchRule("ir_apt_targeting_us", newRule);
    const after = useStore
      .getState()
      .intelligenceRequirements.find((x) => x.id === "ir_ransomware_initial_access");
    expect(after?.matchRule).toEqual(before?.matchRule);
  });

  it("emits an audit entry with action=ir.match_rule_updated", () => {
    const beforeCount = useStore.getState().audit.length;
    useStore.getState().updateIRMatchRule("ir_apt_targeting_us", newRule);
    const after = useStore.getState().audit;
    expect(after.length).toBe(beforeCount + 1);
    const entry = after[0];
    expect(entry.action).toBe("ir.match_rule_updated");
    expect(entry.resourceKind).toBe("intelligence_requirement");
    expect(entry.resourceId).toBe("ir_apt_targeting_us");
  });

  it("uses the supplied justification when provided", () => {
    useStore
      .getState()
      .updateIRMatchRule("ir_apt_targeting_us", newRule, "Adding Volt Typhoon coverage");
    expect(useStore.getState().audit[0].justification).toBe("Adding Volt Typhoon coverage");
  });

  it("allows clearing the rule (rule = undefined)", () => {
    useStore.getState().updateIRMatchRule("ir_apt_targeting_us", undefined);
    const ir = useStore
      .getState()
      .intelligenceRequirements.find((x) => x.id === "ir_apt_targeting_us");
    expect(ir?.matchRule).toBeUndefined();
  });

  it("does nothing when the IR id doesn't exist", () => {
    const beforeAuditCount = useStore.getState().audit.length;
    const beforeIRs = useStore.getState().intelligenceRequirements;
    useStore.getState().updateIRMatchRule("ir_does_not_exist", newRule);
    expect(useStore.getState().audit.length).toBe(beforeAuditCount);
    expect(useStore.getState().intelligenceRequirements).toEqual(beforeIRs);
  });
});
