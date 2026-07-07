// Explicit research-tier anchor cases — one labeled scenario per rubric tier variant.

import { deriveExpectedBucket } from "./analyst-rubric";
import {
  abuseipdbClaim,
  CALIBRATION_SOURCES,
  greynoiseClaim,
  makeCalibrationEvidence,
  makeCalibrationIndicator,
  vtReputationClaim,
} from "./fixtures";
import { tierById, type RubricSignalTier } from "./rubric-research";
import type { CalibrationCase } from "./types";
import type { Evidence } from "../types";
import type { ScoringScope } from "../scoring";

function tierCase(input: {
  id: string;
  tier: RubricSignalTier;
  indicator: ReturnType<typeof makeCalibrationIndicator>;
  evidence: Evidence[];
  scope: ScoringScope;
  hardConstraints?: CalibrationCase["hardConstraints"];
}): CalibrationCase {
  const tier = tierById(input.tier);
  const rubric = deriveExpectedBucket({
    indicator: input.indicator,
    evidence: input.evidence,
    sources: CALIBRATION_SOURCES,
    scope: input.scope,
  });

  return {
    id: input.id,
    indicator: input.indicator,
    evidence: input.evidence,
    sources: CALIBRATION_SOURCES,
    scope: input.scope,
    expectedBucket: rubric.bucket,
    expectedScoreRange: rubric.scoreRange,
    rationale: `[${tier.id}] ${tier.label}: ${rubric.rationale}`,
    hardConstraints: input.hardConstraints ?? rubric.hardConstraints,
  };
}

/** ~35 research-labeled anchors covering every signal tier from rubric-research. */
export function buildResearchAnchorCases(): CalibrationCase[] {
  const cases: CalibrationCase[] = [];

  // Benign clean consensus (×3)
  for (const index of [0, 1, 2]) {
    const id = `research_benign_${index}`;
    cases.push(
      tierCase({
        id,
        tier: "benign_clean_consensus",
        scope: "external",
        indicator: makeCalibrationIndicator({ id, type: "ip", value: `203.0.113.${index}` }),
        evidence: [
          makeCalibrationEvidence({
            id: `${id}_vt`,
            subjectId: id,
            sourceId: "src_vt",
            claimType: "reputation_assertion",
            claimValue: vtReputationClaim(0, 0, 91),
            signal: "contradicting",
            sourceConfidence: 0.9,
          }),
          makeCalibrationEvidence({
            id: `${id}_abuse`,
            subjectId: id,
            sourceId: "src_abuseipdb",
            claimType: "reputation_assertion",
            claimValue: abuseipdbClaim(0, 0),
            signal: "contradicting",
            sourceConfidence: 0.85,
          }),
          makeCalibrationEvidence({
            id: `${id}_gn`,
            subjectId: id,
            sourceId: "src_greynoise",
            claimType: "greynoise_classification",
            claimValue: greynoiseClaim(index === 0 ? "benign" : "unknown"),
            signal: "contradicting",
            sourceConfidence: 0.8,
          }),
        ],
      })
    );
  }

  // Mass scanner / noise (×3)
  for (const index of [0, 1, 2]) {
    const id = `research_scanner_${index}`;
    cases.push(
      tierCase({
        id,
        tier: "noise_mass_scanner",
        scope: "external",
        indicator: makeCalibrationIndicator({
          id,
          type: "ip",
          value: `198.18.${index}.1`,
          isMassScanner: true,
        }),
        evidence: [
          makeCalibrationEvidence({
            id: `${id}_gn`,
            subjectId: id,
            sourceId: "src_greynoise",
            claimType: "greynoise_classification",
            claimValue: greynoiseClaim("benign"),
            signal: "contradicting",
            sourceConfidence: 0.9,
          }),
          makeCalibrationEvidence({
            id: `${id}_otx`,
            subjectId: id,
            sourceId: "src_mandiant",
            claimType: "reputation_assertion",
            claimValue: "Community: scanner tag (weak)",
            signal: "supporting",
            sourceConfidence: 0.4,
          }),
        ],
      })
    );
  }

  // Weak VT dissent — IP, domain, URL (×5)
  const weakVtVariants: Array<{ id: string; type: "ip" | "domain" | "url"; value: string; m: number }> = [
    { id: "research_weak_ip", type: "ip", value: "192.0.2.55", m: 5 },
    { id: "research_weak_ip2", type: "ip", value: "192.0.2.56", m: 8 },
    { id: "research_weak_domain", type: "domain", value: "weak-dissent.example", m: 4 },
    { id: "research_weak_domain2", type: "domain", value: "solcool-style.example", m: 6 },
    { id: "research_weak_url", type: "url", value: "https://weak-dissent.example/lure", m: 3 },
  ];
  for (const variant of weakVtVariants) {
    cases.push(
      tierCase({
        id: variant.id,
        tier: "weak_vt_dissent",
        scope: "external",
        indicator: makeCalibrationIndicator({ id: variant.id, type: variant.type, value: variant.value }),
        evidence: [
          makeCalibrationEvidence({
            id: `${variant.id}_vt`,
            subjectId: variant.id,
            sourceId: "src_vt",
            claimType: "reputation_assertion",
            claimValue: vtReputationClaim(variant.m, 1, 90 - variant.m),
            signal: "supporting",
            sourceConfidence: 0.45,
          }),
        ],
      })
    );
  }

  // Moderate single vendor — AbuseIPDB and strong VT (×5)
  const moderateVariants = [
    { id: "research_mod_abuse75", abuse: 75, vtM: 0 },
    { id: "research_mod_abuse87", abuse: 87, vtM: 2 },
    { id: "research_mod_abuse100", abuse: 100, vtM: 0 },
    { id: "research_mod_vt18", abuse: 0, vtM: 18 },
    { id: "research_mod_vt22", abuse: 40, vtM: 22 },
  ];
  for (const variant of moderateVariants) {
    const evidence: Evidence[] = [];
    if (variant.abuse > 0) {
      evidence.push(
        makeCalibrationEvidence({
          id: `${variant.id}_abuse`,
          subjectId: variant.id,
          sourceId: "src_abuseipdb",
          claimType: "reputation_assertion",
          claimValue: abuseipdbClaim(variant.abuse, Math.max(3, variant.abuse)),
          signal: "supporting",
          sourceConfidence: variant.abuse >= 75 ? 1 : 0.75,
        })
      );
    }
    if (variant.vtM > 0) {
      evidence.push(
        makeCalibrationEvidence({
          id: `${variant.id}_vt`,
          subjectId: variant.id,
          sourceId: "src_vt",
          claimType: "reputation_assertion",
          claimValue: vtReputationClaim(variant.vtM, 2, 90 - variant.vtM),
          signal: "supporting",
          sourceConfidence: 0.85,
        })
      );
    }
    cases.push(
      tierCase({
        id: variant.id,
        tier: "moderate_single_vendor",
        scope: "external",
        indicator: makeCalibrationIndicator({
          id: variant.id,
          type: "ip",
          value: `203.0.114.${variant.abuse || variant.vtM}`,
        }),
        evidence,
      })
    );
  }

  // Strong multi-source (×5)
  for (const index of [0, 1, 2, 3, 4]) {
    const id = `research_multi_${index}`;
    cases.push(
      tierCase({
        id,
        tier: "strong_multi_source",
        scope: "external",
        indicator: makeCalibrationIndicator({
          id,
          type: "ip",
          value: `198.51.100.${50 + index}`,
          activityClass: "c2",
        }),
        evidence: [
          makeCalibrationEvidence({
            id: `${id}_abuse`,
            subjectId: id,
            sourceId: "src_abuseipdb",
            claimType: "reputation_assertion",
            claimValue: abuseipdbClaim(100, 80),
            signal: "supporting",
            sourceConfidence: 1,
          }),
          makeCalibrationEvidence({
            id: `${id}_vt`,
            subjectId: id,
            sourceId: "src_vt",
            claimType: "reputation_assertion",
            claimValue: vtReputationClaim(20, 2, 69),
            signal: "supporting",
            sourceConfidence: 0.85,
          }),
          makeCalibrationEvidence({
            id: `${id}_gn`,
            subjectId: id,
            sourceId: "src_greynoise",
            claimType: "greynoise_classification",
            claimValue: greynoiseClaim("malicious"),
            signal: "supporting",
            sourceConfidence: 0.82,
          }),
          makeCalibrationEvidence({
            id: `${id}_mandiant`,
            subjectId: id,
            sourceId: "src_mandiant",
            claimType: "campaign_association",
            claimValue: "Mandiant: active intrusion infrastructure",
            signal: "supporting",
            sourceConfidence: 0.85,
          }),
        ],
      })
    );
  }

  // Tenant confirmed — full scope (×5)
  for (const index of [0, 1, 2, 3, 4]) {
    const id = `research_tenant_${index}`;
    const indicator = makeCalibrationIndicator({
      id,
      type: "ip",
      value: `10.10.10.${index}`,
      internalObservation: true,
      activityClass: "c2",
    });
    const evidence: Evidence[] = [
      makeCalibrationEvidence({
        id: `${id}_siem`,
        subjectId: id,
        sourceId: "src_internal_siem",
        claimType: index % 2 === 0 ? "network_telemetry" : "sigma_match",
        claimValue:
          index % 2 === 0
            ? "SIEM: outbound beaconing to external host"
            : "Sigma: suspicious jitter beacon rule fired",
        signal: "supporting",
        sourceConfidence: 0.92,
      }),
    ];
    if (index >= 2) {
      evidence.push(
        makeCalibrationEvidence({
          id: `${id}_mandiant`,
          subjectId: id,
          sourceId: "src_mandiant",
          claimType: "campaign_association",
          claimValue: "Mandiant: attributed to active campaign",
          signal: "supporting",
          sourceConfidence: 0.82,
        })
      );
    }
    cases.push(
      tierCase({
        id,
        tier: "tenant_confirmed",
        scope: "full",
        indicator,
        evidence,
      })
    );
  }

  // Known false positive pattern — external must not be high (×2)
  for (const index of [0, 1]) {
    const id = `research_fp_${index}`;
    cases.push(
      tierCase({
        id,
        tier: "known_false_positive",
        scope: "external",
        indicator: makeCalibrationIndicator({
          id,
          type: "ip",
          value: index === 0 ? "8.8.8.8" : "1.1.1.1",
          tags: ["false-positive-historic"],
        }),
        evidence: [
          makeCalibrationEvidence({
            id: `${id}_vt`,
            subjectId: id,
            sourceId: "src_vt",
            claimType: "reputation_assertion",
            claimValue: vtReputationClaim(index === 0 ? 12 : 8, 1, 78),
            signal: "supporting",
            sourceConfidence: 0.7,
          }),
          makeCalibrationEvidence({
            id: `${id}_gn`,
            subjectId: id,
            sourceId: "src_greynoise",
            claimType: "greynoise_classification",
            claimValue: greynoiseClaim("benign"),
            signal: "contradicting",
            sourceConfidence: 0.9,
          }),
        ],
        hardConstraints: ["no_high_external"],
      })
    );
  }

  return cases;
}
