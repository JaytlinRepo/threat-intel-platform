import { describe, expect, it } from "vitest";
import {
  applyThreatFocusViewFilter,
  evaluateIndicatorThreatFocus,
  isExactIndicatorValueLookup,
} from "@/lib/indicator-threat-focus";
import { SCORE_MASS_SCANNER_CEILING } from "@/lib/scoring";
import { applyWorkspaceObservationScoring } from "@/lib/connectors/apply-workspace-observation-scoring";
import { REF } from "@/lib/reference-iocs";
import type { Integration } from "@/lib/types";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

const greynoise = makeSource({ id: "src_greynoise", name: "GreyNoise", category: "vendor" });
const siem = makeSource({ id: "src_internal_siem", category: "internal", reliability: 0.95 });
const sources = { [greynoise.id]: greynoise, [siem.id]: siem };

const splunkIntegration: Integration = {
  id: "int_splunk",
  kind: "splunk_es",
  category: "detection_response",
  displayName: "Splunk ES",
  vendor: "Splunk",
  status: "healthy",
  authConfigured: true,
  pushIntervalSeconds: 60,
  pullIntervalSeconds: 120,
  pushCount24h: 0,
  pullCount24h: 0,
  errorCount24h: 0,
  workspaceId: "9f2c7b34-1e8a-4f0d-b9c1-3e1a8f2c7b34",
  createdAt: NOW.toISOString(),
  updatedAt: NOW.toISOString(),
  createdBy: "u_test",
};

describe("evaluateIndicatorThreatFocus alignment", () => {
  it("suppresses mass scanners with vendor benign and allow recommendation", () => {
    const indicator = makeIndicator({
      isMassScanner: true,
      internalObservation: false,
      activityClass: "scanning",
    });
    const evidence = [
      makeEvidence({
        claimType: "greynoise_classification",
        signal: "contradicting",
        sourceId: greynoise.id,
      }),
    ];
    const decision = evaluateIndicatorThreatFocus({ indicator, evidence, sources });

    expect(decision.verdict.score).toBeLessThanOrEqual(SCORE_MASS_SCANNER_CEILING);
    expect(decision.enforcementPosture).toBe("allow");
    expect(decision.recommendationAction).toBe("allow");
    expect(decision.suppressInThreatFocusView).toBe(true);
    expect(decision.tenantThreat).toBe(false);
  });

  it("surfaces mass scanners after Splunk telemetry elevates tenant context", () => {
    const indicator = makeIndicator({
      id: "ind_ms",
      type: "ip",
      value: REF.apt29C2,
      isMassScanner: true,
      internalObservation: false,
      activityClass: "scanning",
    });
    const vendorEvidence = [
      makeEvidence({
        id: "ev_gn",
        subjectId: indicator.id,
        claimType: "greynoise_classification",
        signal: "contradicting",
        sourceId: greynoise.id,
      }),
    ];
    const scoring = applyWorkspaceObservationScoring({
      integration: splunkIntegration,
      actorId: "u_test",
      observations: [
        {
          externalId: "splunk:local:ip:test:day",
          workspaceId: "9f2c7b34-1e8a-4f0d-b9c1-3e1a8f2c7b34",
          indicatorType: "ip",
          indicatorValue: REF.apt29C2,
          observed: true,
          encounterCount: 8,
          lastObservedAt: NOW.toISOString(),
          dispositionOutcome: "blocked",
        },
      ],
      indicators: [indicator],
      evidence: vendorEvidence,
      tenantWorkspaceIds: ["9f2c7b34-1e8a-4f0d-b9c1-3e1a8f2c7b34"],
      consortiumHubEnabled: true,
      now: NOW.toISOString(),
    });

    const mergedIndicator = scoring.indicatorsToUpdate[0]!;
    const mergedEvidence = [...vendorEvidence, ...scoring.evidenceToCreate];
    const decision = evaluateIndicatorThreatFocus({
      indicator: mergedIndicator,
      evidence: mergedEvidence,
      sources,
    });

    // Tenant telemetry builds the score in full scope; mass-scanner ceiling lifts.
    expect(decision.tenantThreat).toBe(true);
    expect(decision.suppressInThreatFocusView).toBe(false);
    expect(decision.verdict.score).toBeGreaterThan(SCORE_MASS_SCANNER_CEILING);
    expect(decision.recommendationAction).not.toBe("allow");
  });

  it("surfaces tenant-vendor conflict as monitor, not hidden", () => {
    const indicator = makeIndicator({
      isMassScanner: true,
      internalObservation: true,
      activityClass: "scanning",
    });
    const evidence = [
      makeEvidence({
        claimType: "greynoise_classification",
        signal: "contradicting",
        sourceId: greynoise.id,
      }),
      makeEvidence({
        claimType: "network_telemetry",
        signal: "supporting",
        sourceId: siem.id,
      }),
    ];
    const decision = evaluateIndicatorThreatFocus({ indicator, evidence, sources });

    expect(decision.tenantVendorConflict).toBe(true);
    expect(decision.recommendationAction).toBe("monitor");
    expect(decision.suppressInThreatFocusView).toBe(false);
  });

  it("never suppresses block recommendations", () => {
    const indicator = makeIndicator({ activityClass: "c2", internalObservation: true });
    const evidence = [
      makeEvidence({
        claimType: "network_telemetry",
        signal: "supporting",
        sourceId: siem.id,
      }),
    ];
    const decision = evaluateIndicatorThreatFocus({ indicator, evidence, sources });

    expect(decision.recommendationAction).toBe("block");
    expect(decision.suppressInThreatFocusView).toBe(false);
  });

  it("keeps medium+ scores visible even with an internet-noise tag", () => {
    const abuse = makeSource({
      id: "src_abuseipdb",
      name: "AbuseIPDB",
      category: "vendor",
      independentDimension: "community_reports",
      reliability: 0.85,
    });
    const otx = makeSource({
      id: "src_alienvault_otx",
      name: "OTX",
      category: "open_source",
      independentDimension: "open_community",
      reliability: 0.7,
    });
    const sourcesWithAbuse = { ...sources, [abuse.id]: abuse, [otx.id]: otx };
    const indicator = makeIndicator({
      id: "ind_tor",
      value: "185.220.101.42",
      activityClass: "scanning",
      isMassScanner: false,
      internalObservation: false,
      tags: ["internet-noise", "tor-exit"],
    });
    const evidence = [
      makeEvidence({
        id: "ev_gn",
        subjectId: indicator.id,
        claimType: "greynoise_classification",
        claimValue: "GreyNoise: malicious · internet noise · last seen 2026-06-01",
        signal: "supporting",
        sourceId: greynoise.id,
        sourceConfidence: 0.9,
      }),
      makeEvidence({
        id: "ev_abuse",
        subjectId: indicator.id,
        claimType: "reputation_assertion",
        claimValue: "AbuseIPDB confidence 100",
        signal: "supporting",
        sourceId: abuse.id,
        sourceConfidence: 1,
      }),
      makeEvidence({
        id: "ev_otx",
        subjectId: indicator.id,
        claimType: "reputation_assertion",
        claimValue: "OTX pulses: malicious",
        signal: "supporting",
        sourceId: otx.id,
        sourceConfidence: 0.8,
      }),
      makeEvidence({
        id: "ev_tor",
        subjectId: indicator.id,
        claimType: "reputation_assertion",
        claimValue: "present in Tor Project exit list",
        signal: "supporting",
        sourceId: greynoise.id,
        sourceConfidence: 0.95,
      }),
    ];
    const decision = evaluateIndicatorThreatFocus({
      indicator,
      evidence,
      sources: sourcesWithAbuse,
    });

    expect(decision.verdict.score).toBeGreaterThanOrEqual(200);
    expect(decision.suppressInThreatFocusView).toBe(false);
    expect(decision.suppressReason).toBe("elevated_score");
  });
});

describe("exact value lookup bypass", () => {
  it("includes suppressed noise when the exact IOC value is searched", () => {
    const noisy = makeIndicator({
      id: "ind_noise",
      value: "203.0.113.99",
      isMassScanner: true,
      internalObservation: false,
      activityClass: "scanning",
    });
    const evidence = [
      makeEvidence({
        subjectId: "ind_noise",
        claimType: "greynoise_classification",
        signal: "contradicting",
        sourceId: greynoise.id,
      }),
    ];

    expect(isExactIndicatorValueLookup("203.0.113.99", noisy)).toBe(true);

    const filtered = applyThreatFocusViewFilter([noisy], evidence, sources, {
      focusOnThreats: true,
      exactLookupValue: "203.0.113.99",
    });
    expect(filtered.visible.map((i) => i.id)).toEqual(["ind_noise"]);
    expect(filtered.suppressedCount).toBe(0);
  });

  it("still suppresses when search text is only a partial match", () => {
    const noisy = makeIndicator({
      id: "ind_noise",
      value: "203.0.113.99",
      isMassScanner: true,
      internalObservation: false,
      activityClass: "scanning",
    });
    const filtered = applyThreatFocusViewFilter([noisy], [], sources, {
      focusOnThreats: true,
      exactLookupValue: "203.0.113",
    });
    expect(filtered.visible).toHaveLength(0);
    expect(filtered.suppressedCount).toBe(1);
  });
});
