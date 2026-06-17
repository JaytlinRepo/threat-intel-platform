import { describe, expect, it } from "vitest";
import {
  extractIndicatorBridgeKeys,
  groupByBridgeKey,
  groupTransitiveArtifacts,
} from "@/lib/cluster-bridges";
import { makeEvidence, makeIndicator } from "./fixtures";

describe("cluster-bridges", () => {
  it("extracts TLS cert template from tls_observation claims", () => {
    const indicator = makeIndicator({ id: "ind_a" });
    const evidence = [
      makeEvidence({
        id: "ev_cert",
        subjectId: "ind_a",
        claimType: "tls_observation",
        claimValue: "TLS cert CN matches NOBELIUM template, valid 90d, issued by R3.",
      }),
    ];
    const keys = extractIndicatorBridgeKeys(indicator, evidence);
    expect(keys.some((k) => k.kind === "tls_cert_template")).toBe(true);
  });

  it("groups indicators sharing a cert template fingerprint", () => {
    const indicators = [
      makeIndicator({ id: "ind_a" }),
      makeIndicator({ id: "ind_b" }),
    ];
    const evidence = [
      makeEvidence({
        id: "ev_a",
        subjectId: "ind_a",
        claimType: "tls_observation",
        claimValue: "TLS cert CN matches NOBELIUM template, valid 90d.",
      }),
      makeEvidence({
        id: "ev_b",
        subjectId: "ind_b",
        claimType: "tls_observation",
        claimValue: "TLS cert CN matches NOBELIUM template, valid 30d.",
      }),
    ];
    const groups = groupByBridgeKey(indicators, evidence);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.indicatorIds.sort()).toEqual(["ind_a", "ind_b"]);
  });

  it("forms transitive artifact components from infrastructure_overlap", () => {
    const indicators = [makeIndicator({ id: "ind_c2" }), makeIndicator({ id: "ind_hash" })];
    const evidence = [
      makeEvidence({
        id: "ev_bridge",
        subjectId: "ind_hash",
        claimType: "infrastructure_overlap",
        isTransitive: true,
        bridgingEntityId: "ind_c2",
        claimValue: "Bridges via shared C2 with prior sample.",
      }),
    ];
    const groups = groupTransitiveArtifacts(indicators, evidence);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.indicatorIds.sort()).toEqual(["ind_c2", "ind_hash"]);
  });
});
