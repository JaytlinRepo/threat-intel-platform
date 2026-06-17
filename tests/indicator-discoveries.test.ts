import { describe, expect, it } from "vitest";
import { discoveredAssociationsForIndicator } from "@/lib/indicator-discoveries";
import { seedEvidence, seedIndicators } from "@/lib/seed";
import { makeSource } from "./fixtures";

const sources = {
  src_mandiant: makeSource({ id: "src_mandiant", independentDimension: "commercial_intel_b" }),
  src_recordedfuture: makeSource({
    id: "src_recordedfuture",
    independentDimension: "commercial_intel_a",
  }),
  src_internal_siem: makeSource({ id: "src_internal_siem", independentDimension: "internal" }),
  src_internal_edr: makeSource({ id: "src_internal_edr", independentDimension: "internal" }),
  src_analyst_priya: makeSource({
    id: "src_analyst_priya",
    category: "human",
    independentDimension: "human_analyst_priya",
  }),
  src_alienvault_otx: makeSource({
    id: "src_alienvault_otx",
    independentDimension: "open_community",
  }),
  src_greynoise: makeSource({ id: "src_greynoise", independentDimension: "internet_scanning" }),
  src_sandbox: makeSource({ id: "src_sandbox", independentDimension: "sandbox" }),
  src_vt: makeSource({ id: "src_vt", independentDimension: "av_aggregator" }),
  src_misp_partner: makeSource({ id: "src_misp_partner", independentDimension: "sector_sharing" }),
};

describe("discoveredAssociationsForIndicator", () => {
  it("returns emergent clusters that include the indicator", () => {
    const discoveries = discoveredAssociationsForIndicator(
      "ind_004",
      seedIndicators,
      seedEvidence,
      sources
    );
    expect(discoveries.length).toBeGreaterThan(0);
    expect(discoveries.every((d) => d.kind === "emergent")).toBe(true);
    expect(discoveries.every((d) => d.indicatorIds.includes("ind_004"))).toBe(true);
  });
});
