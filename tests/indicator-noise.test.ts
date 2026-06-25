import { describe, expect, it } from "vitest";
import {
  INTERNET_NOISE_TAG,
  classifyInternetNoise,
  internetNoiseTagsForVendorClaim,
  partitionIndicatorsByInternetNoise,
} from "@/lib/indicator-noise";
import { REF } from "@/lib/reference-iocs";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

const sources = {
  src_greynoise: makeSource({ id: "src_greynoise", category: "vendor" }),
  src_internal_siem: makeSource({ id: "src_internal_siem", category: "internal" }),
};

describe("classifyInternetNoise", () => {
  it("suppresses mass scanners without tenant sightings", () => {
    const indicator = makeIndicator({
      isMassScanner: true,
      internalObservation: false,
      activityClass: "scanning",
    });
    const result = classifyInternetNoise({ indicator, evidence: [], sources });
    expect(result.suppressByDefault).toBe(true);
    expect(result.reason).toBe("mass_scanner_no_tenant_sighting");
  });

  it("keeps mass scanners when Splunk telemetry is present", () => {
    const indicator = makeIndicator({
      isMassScanner: true,
      internalObservation: true,
      activityClass: "scanning",
    });
    const evidence = [
      makeEvidence({
        claimType: "network_telemetry",
        sourceId: "src_internal_siem",
        signal: "supporting",
      }),
    ];
    const result = classifyInternetNoise({ indicator, evidence, sources });
    expect(result.suppressByDefault).toBe(false);
    expect(result.reason).toBe("tenant_relevant");
  });

  it("keeps high-risk activity even when vendor says benign", () => {
    const indicator = makeIndicator({
      isMassScanner: true,
      internalObservation: false,
      activityClass: "c2",
    });
    const evidence = [
      makeEvidence({
        claimType: "greynoise_classification",
        signal: "contradicting",
        sourceId: "src_greynoise",
      }),
    ];
    const result = classifyInternetNoise({ indicator, evidence, sources });
    expect(result.suppressByDefault).toBe(false);
    expect(result.reason).toBe("high_risk_activity");
  });
});

describe("partitionIndicatorsByInternetNoise", () => {
  it("splits noisy and threat-focused inventory", () => {
    const noisy = makeIndicator({
      id: "ind_noise",
      value: "203.0.113.99",
      isMassScanner: true,
      internalObservation: false,
      activityClass: "scanning",
    });
    const threat = makeIndicator({
      id: "ind_threat",
      value: REF.apt29C2,
      internalObservation: true,
      activityClass: "c2",
    });
    const partitioned = partitionIndicatorsByInternetNoise(
      [noisy, threat],
      [
        makeEvidence({
          id: "ev_noise",
          subjectId: "ind_noise",
          claimType: "greynoise_classification",
          signal: "contradicting",
          sourceId: "src_greynoise",
        }),
        makeEvidence({
          id: "ev_threat",
          subjectId: "ind_threat",
          claimType: "network_telemetry",
          signal: "supporting",
          sourceId: "src_internal_siem",
        }),
      ],
      sources
    );
    expect(partitioned.threatFocused.map((i) => i.id)).toEqual(["ind_threat"]);
    expect(partitioned.suppressed.map((i) => i.id)).toEqual(["ind_noise"]);
    expect(partitioned.suppressedCount).toBe(1);
  });
});

describe("internetNoiseTagsForVendorClaim", () => {
  it("tags vendor benign mass scanners at ingest", () => {
    expect(
      internetNoiseTagsForVendorClaim({
        existingTags: [],
        isMassScanner: true,
        signal: "contradicting",
      })
    ).toContain(INTERNET_NOISE_TAG);
  });
});
