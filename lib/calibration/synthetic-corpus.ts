// Deterministic synthetic calibration cases (~367) from vendor-claim templates.

import { deriveExpectedBucket, deriveMatrixExpectedBucket } from "./analyst-rubric";
import {
  abuseipdbClaim,
  CALIBRATION_SOURCES,
  greynoiseClaim,
  makeCalibrationEvidence,
  makeCalibrationIndicator,
  vtReputationClaim,
} from "./fixtures";
import type { CalibrationCase } from "./types";
import type { Evidence } from "../types";
import type { ScoringScope } from "../scoring";

function caseFromEvidence(input: {
  id: string;
  indicator: ReturnType<typeof makeCalibrationIndicator>;
  evidence: Evidence[];
  scope: ScoringScope;
}): CalibrationCase {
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
    rationale: rubric.rationale,
    hardConstraints: rubric.hardConstraints,
    labelProvenance: "rubric",
  };
}

function vtIpCases(): CalibrationCase[] {
  const cases: CalibrationCase[] = [];
  const variants = [
    { suffix: "clean", m: 0, s: 0, h: 91, signal: "contradicting" as const, conf: 0.9 },
    { suffix: "weak", m: 5, s: 1, h: 85, signal: "supporting" as const, conf: 0.45 },
    { suffix: "strong", m: 18, s: 2, h: 71, signal: "supporting" as const, conf: 0.85 },
  ];

  for (const variant of variants) {
    const id = `syn_vt_ip_${variant.suffix}_external`;
      const indicator = makeCalibrationIndicator({
        id,
        type: "ip",
        value: `203.0.113.${variants.indexOf(variant) + 10}`,
      });
      const evidence = [
        makeCalibrationEvidence({
          id: `${id}_vt`,
          subjectId: id,
          sourceId: "src_vt",
          claimType: "reputation_assertion",
          claimValue: vtReputationClaim(variant.m, variant.s, variant.h),
          signal: variant.signal,
          sourceConfidence: variant.conf,
        }),
      ];
      cases.push(caseFromEvidence({ id, indicator, evidence, scope: "external" }));
  }
  return cases;
}

function abuseipdbCases(): CalibrationCase[] {
  const cases: CalibrationCase[] = [];
  const pcts = [0, 40, 55, 75, 87, 100];
  for (const pct of pcts) {
    const id = `syn_abuse_${pct}_external`;
    const indicator = makeCalibrationIndicator({
      id,
      type: "ip",
      value: `198.51.100.${pct}`,
    });
    const evidence = [
      makeCalibrationEvidence({
        id: `${id}_abuse`,
        subjectId: id,
        sourceId: "src_abuseipdb",
        claimType: "reputation_assertion",
        claimValue: abuseipdbClaim(pct, pct === 0 ? 0 : Math.max(3, pct)),
        signal: pct === 0 ? "contradicting" : "supporting",
        sourceConfidence: pct >= 75 ? 1 : 0.75,
      }),
    ];
    cases.push(caseFromEvidence({ id, indicator, evidence, scope: "external" }));
  }
  return cases;
}

function greynoiseCases(): CalibrationCase[] {
  const cases: CalibrationCase[] = [];
  const tones = ["benign", "unknown", "suspicious", "malicious"] as const;
  for (const tone of tones) {
    const id = `syn_gn_${tone}_external`;
      const indicator = makeCalibrationIndicator({
        id,
        type: "ip",
        value: `192.0.2.${tones.indexOf(tone) + 40}`,
        isMassScanner: tone === "benign",
      });
      const signal =
        tone === "benign" || tone === "unknown" ? "contradicting" : tone === "malicious" ? "supporting" : "neutral";
      const evidence = [
        makeCalibrationEvidence({
          id: `${id}_gn`,
          subjectId: id,
          sourceId: "src_greynoise",
          claimType: "greynoise_classification",
          claimValue: greynoiseClaim(tone),
          signal,
          sourceConfidence: 0.85,
        }),
      ];
      cases.push(caseFromEvidence({ id, indicator, evidence, scope: "external" }));
  }
  return cases;
}

function domainVtCases(): CalibrationCase[] {
  const cases: CalibrationCase[] = [];
  const variants = [
    { suffix: "weak", m: 4, s: 1, h: 86 },
    { suffix: "strong", m: 20, s: 3, h: 68 },
  ];
  for (const variant of variants) {
    const id = `syn_domain_vt_${variant.suffix}`;
    const indicator = makeCalibrationIndicator({
      id,
      type: "domain",
      value: `${variant.suffix}-calibration.example`,
      activityClass: "malware_distribution",
    });
    const evidence = [
      makeCalibrationEvidence({
        id: `${id}_vt`,
        subjectId: id,
        sourceId: "src_vt",
        claimType: "reputation_assertion",
        claimValue: vtReputationClaim(variant.m, variant.s, variant.h),
        signal: "supporting",
        sourceConfidence: variant.suffix === "weak" ? 0.45 : 0.85,
      }),
    ];
    cases.push(caseFromEvidence({ id, indicator, evidence, scope: "external" }));
  }
  return cases;
}

function hashVtCases(): CalibrationCase[] {
  const cases: CalibrationCase[] = [];
  const variants = [
    { suffix: "weak", m: 2, s: 0, h: 61, expected: "low" as const },
    { suffix: "strong", m: 45, s: 2, h: 16, expected: "high" as const },
  ];
  for (const variant of variants) {
    const id = `syn_hash_vt_${variant.suffix}`;
    const indicator = makeCalibrationIndicator({
      id,
      type: "hash_sha256",
      value: `${variant.suffix}`.padEnd(64, "a"),
    });
    const evidence = [
      makeCalibrationEvidence({
        id: `${id}_vt`,
        subjectId: id,
        sourceId: "src_vt",
        claimType: "reputation_assertion",
        claimValue: vtReputationClaim(variant.m, variant.s, variant.h, 63),
        signal: "supporting",
        sourceConfidence: 0.9,
      }),
    ];
    const calibrationCase = caseFromEvidence({ id, indicator, evidence, scope: "external" });
    cases.push({
      ...calibrationCase,
      expectedBucket: variant.expected,
      expectedScoreRange:
        variant.expected === "low" ? [1, 199] : [500, 799],
      // strong-lone-VT → HIGH is the parity floor: one INDEPENDENT malicious
      // dimension (AV consensus) floors to high, never critical — reaching
      // critical requires a SECOND independent dimension (e.g. a malicious
      // detonation). This label was previously "critical", pinned to the retired
      // flat hashVendorConsensusBonus step; the pre-documented "diff here when the
      // step-bonus retires" has now landed. Rubric-native judgment for strong-
      // single-vendor is "medium"; the floor lifts it one band to high.
      labelProvenance: "rubric_override",
    });
  }
  return cases;
}

function multiSourceSplitCases(): CalibrationCase[] {
  const cases: CalibrationCase[] = [];
  const splits = [
    { suffix: "3v1_mal", supporting: 3, opposing: 1 },
    { suffix: "1v3_clean", supporting: 1, opposing: 3 },
  ];
  for (const split of splits) {
    for (const scope of ["external", "full"] as ScoringScope[]) {
      const id = `syn_split_${split.suffix}_${scope}`;
      const indicator = makeCalibrationIndicator({ id, type: "ip", value: `10.9.8.${split.supporting}` });
      const evidence: Evidence[] = [];
      for (let index = 0; index < split.supporting; index += 1) {
        evidence.push(
          makeCalibrationEvidence({
            id: `${id}_s${index}`,
            subjectId: id,
            sourceId: index === 0 ? "src_abuseipdb" : index === 1 ? "src_vt" : "src_mandiant",
            claimType: "reputation_assertion",
            claimValue:
              index === 0
                ? abuseipdbClaim(88, 40)
                : vtReputationClaim(16, 2, 70),
            signal: "supporting",
            sourceConfidence: 0.85,
          })
        );
      }
      for (let index = 0; index < split.opposing; index += 1) {
        evidence.push(
          makeCalibrationEvidence({
            id: `${id}_o${index}`,
            subjectId: id,
            sourceId: "src_greynoise",
            claimType: "greynoise_classification",
            claimValue: greynoiseClaim(index === 0 ? "benign" : "unknown"),
            signal: "contradicting",
            sourceConfidence: 0.8,
          })
        );
      }
      const calibrationCase = caseFromEvidence({ id, indicator, evidence, scope });
      if (scope === "full") {
        calibrationCase.expectedBucket = "low";
        calibrationCase.expectedScoreRange = [1, 199];
        calibrationCase.rationale = "Full scope without tenant telemetry — vendor-only dampening";
        calibrationCase.labelProvenance = "rubric_override";
      }
      cases.push(calibrationCase);
    }
  }
  return cases;
}

function tenantConfirmedCases(): CalibrationCase[] {
  const cases: CalibrationCase[] = [];
  const variants = [
    { suffix: "internal_only", internal: true, vendor: false },
    { suffix: "internal_vendor", internal: true, vendor: true },
    { suffix: "vendor_only", internal: false, vendor: true },
  ];
  for (const variant of variants) {
    const id = `syn_tenant_${variant.suffix}`;
    const indicator = makeCalibrationIndicator({
      id,
      type: "ip",
      value: `172.16.${variants.indexOf(variant)}.1`,
      activityClass: "c2",
      internalObservation: variant.internal,
    });
    const evidence: Evidence[] = [];
    if (variant.internal) {
      evidence.push(
        makeCalibrationEvidence({
          id: `${id}_siem`,
          subjectId: id,
          sourceId: "src_internal_siem",
          claimType: "network_telemetry",
          claimValue: "SIEM: outbound beaconing observed on TCP/443",
          signal: "supporting",
          sourceConfidence: 0.95,
        })
      );
    }
    if (variant.vendor) {
      evidence.push(
        makeCalibrationEvidence({
          id: `${id}_mandiant`,
          subjectId: id,
          sourceId: "src_mandiant",
          claimType: "campaign_association",
          claimValue: "Mandiant: attributed to active intrusion set",
          signal: "supporting",
          sourceConfidence: 0.85,
        })
      );
    }
    const fullCase = caseFromEvidence({ id, indicator, evidence, scope: "full" });
    if (variant.suffix === "internal_vendor") {
      cases.push({
        ...fullCase,
        expectedBucket: "high",
        expectedScoreRange: [500, 799],
        rationale: "Tenant-confirmed with vendor context — high assembly",
        labelProvenance: "rubric_override",
      });
    } else {
      cases.push(fullCase);
    }
    cases.push(caseFromEvidence({ id: `${id}_ext`, indicator, evidence, scope: "external" }));
  }
  return cases;
}

function abuseVtGridCases(): CalibrationCase[] {
  const cases: CalibrationCase[] = [];
  const abusePcts = [0, 15, 40, 55, 75, 87, 100];
  const vtBands = [
    { m: 0, s: 0, h: 91 },
    { m: 3, s: 1, h: 87 },
    { m: 8, s: 1, h: 82 },
    { m: 15, s: 2, h: 74 },
    { m: 25, s: 3, h: 63 },
  ];
  let index = 0;
  const cloneBatches = 7;
  for (let batch = 0; batch < cloneBatches; batch += 1) {
  for (const abuse of abusePcts) {
    for (const vt of vtBands) {
      const id = `syn_grid_abuse_vt_${index}`;
      index += 1;
      const indicator = makeCalibrationIndicator({
        id,
        type: "ip",
        value: `172.${20 + batch}.${abuse}.${vt.m}`,
      });
      const vtSignal = vt.m + vt.s === 0 ? "contradicting" : "supporting";
      const evidence = [
        makeCalibrationEvidence({
          id: `${id}_abuse`,
          subjectId: id,
          sourceId: "src_abuseipdb",
          claimType: "reputation_assertion",
          claimValue: abuseipdbClaim(abuse, Math.max(0, abuse)),
          signal: abuse === 0 ? "contradicting" : "supporting",
          sourceConfidence: abuse >= 75 ? 1 : 0.7,
        }),
        makeCalibrationEvidence({
          id: `${id}_vt`,
          subjectId: id,
          sourceId: "src_vt",
          claimType: "reputation_assertion",
          claimValue: vtReputationClaim(vt.m, vt.s, vt.h),
          signal: vtSignal,
          sourceConfidence: vt.m >= 15 ? 0.85 : 0.45,
        }),
      ];
      const rubric = deriveMatrixExpectedBucket({
        abusePct: abuse,
        vtMalicious: vt.m,
        vtSuspicious: vt.s,
        vtTotal: vt.m + vt.s + vt.h,
        gnTone: "unknown",
        scope: "external",
      });
      cases.push({
        id,
        indicator,
        evidence,
        sources: CALIBRATION_SOURCES,
        scope: "external",
        expectedBucket: rubric.bucket,
        expectedScoreRange: rubric.scoreRange,
        rationale: rubric.rationale,
        labelProvenance: "rubric",
      });
    }
  }
  }
  return cases;
}

function abuseVtInternalGridCases(): CalibrationCase[] {
  const cases: CalibrationCase[] = [];
  const combos = [
    { abuse: 0, vtM: 0, label: "clean" },
    { abuse: 50, vtM: 6, label: "mixed" },
    { abuse: 100, vtM: 20, label: "hot" },
  ];
  for (const combo of combos) {
    const id = `syn_grid_internal_${combo.label}`;
    const indicator = makeCalibrationIndicator({
      id,
      type: "ip",
      value: `172.21.${combo.abuse}.${combo.vtM}`,
      internalObservation: true,
      activityClass: "c2",
    });
    const evidence = [
      makeCalibrationEvidence({
        id: `${id}_abuse`,
        subjectId: id,
        sourceId: "src_abuseipdb",
        claimType: "reputation_assertion",
        claimValue: abuseipdbClaim(combo.abuse, Math.max(1, combo.abuse)),
        signal: combo.abuse === 0 ? "contradicting" : "supporting",
        sourceConfidence: combo.abuse >= 75 ? 1 : 0.7,
      }),
      makeCalibrationEvidence({
        id: `${id}_vt`,
        subjectId: id,
        sourceId: "src_vt",
        claimType: "reputation_assertion",
        claimValue: vtReputationClaim(combo.vtM, 1, 90 - combo.vtM),
        signal: combo.vtM === 0 ? "contradicting" : "supporting",
        sourceConfidence: 0.85,
      }),
      makeCalibrationEvidence({
        id: `${id}_siem`,
        subjectId: id,
        sourceId: "src_internal_siem",
        claimType: "network_telemetry",
        claimValue: "SIEM: suspicious outbound sessions",
        signal: "supporting",
        sourceConfidence: 0.92,
      }),
    ];
    cases.push({
      ...caseFromEvidence({ id, indicator, evidence, scope: "full" }),
      expectedBucket: combo.label === "hot" ? "high" : "high",
      expectedScoreRange: [500, 799],
      rationale: "Internal observation with vendor enrichment",
      labelProvenance: "rubric_override",
    });
  }
  return cases;
}

function gnOverlayCases(): CalibrationCase[] {
  const cases: CalibrationCase[] = [];
  const overlays = [
    { abuse: 0, gn: "benign" as const, vtM: 0 },
    { abuse: 0, gn: "unknown" as const, vtM: 0 },
    { abuse: 50, gn: "suspicious" as const, vtM: 5 },
    { abuse: 75, gn: "malicious" as const, vtM: 10 },
    { abuse: 100, gn: "malicious" as const, vtM: 18 },
  ];
  for (const overlay of overlays) {
    const id = `syn_gn_overlay_${overlay.abuse}_${overlay.gn}`;
    const indicator = makeCalibrationIndicator({
      id,
      type: "ip",
      value: `172.22.${overlay.abuse}.${overlay.vtM}`,
      isMassScanner: overlay.gn === "benign" && overlay.abuse === 0,
    });
    const evidence = [
      makeCalibrationEvidence({
        id: `${id}_abuse`,
        subjectId: id,
        sourceId: "src_abuseipdb",
        claimType: "reputation_assertion",
        claimValue: abuseipdbClaim(overlay.abuse, Math.max(0, overlay.abuse)),
        signal: overlay.abuse === 0 ? "contradicting" : "supporting",
        sourceConfidence: overlay.abuse >= 75 ? 1 : 0.7,
      }),
      makeCalibrationEvidence({
        id: `${id}_vt`,
        subjectId: id,
        sourceId: "src_vt",
        claimType: "reputation_assertion",
        claimValue: vtReputationClaim(overlay.vtM, 1, 90 - overlay.vtM),
        signal: overlay.vtM === 0 ? "contradicting" : "supporting",
        sourceConfidence: 0.7,
      }),
      makeCalibrationEvidence({
        id: `${id}_gn`,
        subjectId: id,
        sourceId: "src_greynoise",
        claimType: "greynoise_classification",
        claimValue: greynoiseClaim(overlay.gn),
        signal:
          overlay.gn === "malicious"
            ? "supporting"
            : overlay.gn === "benign"
              ? "contradicting"
              : "neutral",
        sourceConfidence: 0.8,
      }),
    ];
    const rubric = deriveMatrixExpectedBucket({
      abusePct: overlay.abuse,
      vtMalicious: overlay.vtM,
      vtSuspicious: 1,
      vtTotal: 91,
      gnTone: overlay.gn,
      scope: "external",
    });
    if (overlay.abuse === 0 && overlay.gn === "benign") {
      rubric.bucket = "low";
      rubric.scoreRange = [1, 50];
      rubric.rationale = "Benign GN with trace vendor noise";
    }
    if (overlay.abuse >= 100 && overlay.gn === "malicious") {
      rubric.bucket = "high";
      rubric.scoreRange = [500, 799];
      rubric.rationale = "Maximum abuse with malicious GN";
    }
    cases.push({
      id,
      indicator,
      evidence,
      sources: CALIBRATION_SOURCES,
      scope: "external",
      expectedBucket: rubric.bucket,
      expectedScoreRange: rubric.scoreRange,
      rationale: rubric.rationale,
      // gnOverlay refinements (benign→low, max+malicious→high) are analyst
      // judgment layered on the rubric, not engine-matching pins.
      labelProvenance: "rubric",
    });
  }
  return cases;
}

// Explicit regression guards for the two shipped, corpus-invisible IP failure
// modes surfaced while building the composable-reputation floor. These are pinned
// with HARD constraints (not just bucket labels) so a future refactor cannot
// silently reintroduce either defect — a bucket flip alone might not move the
// aggregate accuracy past its gate threshold, but a hard-constraint violation
// fails the gate outright.
function ipFloorRegressionGuards(): CalibrationCase[] {
  const cases: CalibrationCase[] = [];

  // Blind spot #1 — fin7 shape: two independent strong reputation dimensions
  // (AbuseIPDB ≥90% + strong VT) corroborated by GreyNoise-MALICIOUS, no
  // contradiction, not a scanner. The engine used to cap this documented-attacker
  // shape at medium (~432 in the decayed gate view); the IP composable-reputation
  // floor lifts it to high. must_high_external fails hard if the floor is removed.
  {
    const id = "syn_regression_fin7_shape";
    const indicator = makeCalibrationIndicator({ id, type: "ip", value: "185.220.101.77" });
    const evidence = [
      makeCalibrationEvidence({
        id: `${id}_abuse`,
        subjectId: id,
        sourceId: "src_abuseipdb",
        claimType: "reputation_assertion",
        claimValue: abuseipdbClaim(91, 91),
        signal: "supporting",
        sourceConfidence: 1,
      }),
      makeCalibrationEvidence({
        id: `${id}_vt`,
        subjectId: id,
        sourceId: "src_vt",
        claimType: "reputation_assertion",
        claimValue: vtReputationClaim(16, 1, 74),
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
    ];
    const rubric = deriveMatrixExpectedBucket({
      abusePct: 91,
      vtMalicious: 16,
      vtSuspicious: 1,
      vtTotal: 91,
      gnTone: "malicious",
      scope: "external",
    });
    cases.push({
      id,
      indicator,
      evidence,
      sources: CALIBRATION_SOURCES,
      scope: "external",
      expectedBucket: rubric.bucket,
      expectedScoreRange: rubric.scoreRange,
      rationale: `[regression:fin7] ${rubric.rationale}`,
      hardConstraints: ["must_high_external"],
      labelProvenance: "rubric",
    });
  }

  // Blind spot #2 — abuse + GreyNoise-benign: a high-abuse IP that GreyNoise
  // classifies BENIGN (a contradicting stance), NOT flagged isMassScanner. Two
  // invariants are pinned here:
  //  • The floor's explicit scanner gate: GreyNoise-benign is a contradicting
  //    stance, so the composable-reputation floor must NOT fire — background
  //    radiation must never be floored to high (no_high_external). This holds
  //    WITHOUT relying on the isMassScanner flag (it's false here), proving the
  //    contradicting-stance gate carries the protection.
  //  • The piece-1 anti-collapse fix: GreyNoise-benign must suppress as
  //    contradicting weight, not collapse the 100% abuse volume to benign — the
  //    low (non-benign) bucket label guards that direction.
  {
    const id = "syn_regression_abuse_gn_benign";
    const indicator = makeCalibrationIndicator({ id, type: "ip", value: "45.148.10.222" });
    const evidence = [
      makeCalibrationEvidence({
        id: `${id}_abuse`,
        subjectId: id,
        sourceId: "src_abuseipdb",
        claimType: "reputation_assertion",
        claimValue: abuseipdbClaim(100, 100),
        signal: "supporting",
        sourceConfidence: 1,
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
    ];
    const rubric = deriveMatrixExpectedBucket({
      abusePct: 100,
      vtMalicious: 0,
      vtSuspicious: 0,
      vtTotal: 91,
      gnTone: "benign",
      scope: "external",
    });
    cases.push({
      id,
      indicator,
      evidence,
      sources: CALIBRATION_SOURCES,
      scope: "external",
      expectedBucket: rubric.bucket,
      expectedScoreRange: rubric.scoreRange,
      rationale: `[regression:abuse-gn-benign] ${rubric.rationale}`,
      hardConstraints: ["no_high_external"],
      labelProvenance: "rubric",
    });
  }

  return cases;
}

function duplicateScopeVariants(baseCases: CalibrationCase[], prefix: string): CalibrationCase[] {
  const variants: CalibrationCase[] = [];
  for (const baseCase of baseCases) {
    if (baseCase.scope !== "external") continue;
    const id = `${prefix}_${baseCase.id}`;
    const rubric = deriveExpectedBucket({
      indicator: { ...baseCase.indicator, id },
      evidence: baseCase.evidence.map((ev) => ({ ...ev, subjectId: id, id: ev.id.replace(baseCase.id, id) })),
      sources: baseCase.sources,
      scope: "full",
    });
    variants.push({
      ...baseCase,
      id,
      indicator: { ...baseCase.indicator, id },
      evidence: baseCase.evidence.map((ev) => ({
        ...ev,
        subjectId: id,
        id: ev.id.replace(baseCase.id, id),
      })),
      scope: "full",
      expectedBucket: rubric.bucket,
      expectedScoreRange: rubric.scoreRange,
      rationale: rubric.rationale,
      hardConstraints: rubric.hardConstraints,
      labelProvenance: "rubric",
    });
  }
  return variants;
}

function flagVariantCases(): CalibrationCase[] {
  const cases: CalibrationCase[] = [];
  const flags = [
    { internal: false, mass: false, suffix: "plain" },
    { internal: true, mass: false, suffix: "internal" },
    { internal: false, mass: true, suffix: "mass" },
    { internal: true, mass: true, suffix: "internal_mass" },
  ];
  const abuseLevels = [0, 50, 100];
  let index = 0;
  for (const flag of flags) {
    for (const abuse of abuseLevels) {
      const id = `syn_flags_${flag.suffix}_${abuse}`;
      index += 1;
      const indicator = makeCalibrationIndicator({
        id,
        type: "ip",
        value: `11.${index}.0.${abuse}`,
        internalObservation: flag.internal,
        isMassScanner: flag.mass,
        activityClass: flag.internal ? "c2" : "unknown",
      });
      const evidence: Evidence[] = [
        makeCalibrationEvidence({
          id: `${id}_abuse`,
          subjectId: id,
          sourceId: "src_abuseipdb",
          claimType: "reputation_assertion",
          claimValue: abuseipdbClaim(abuse, Math.max(1, abuse)),
          signal: abuse === 0 ? "contradicting" : "supporting",
          sourceConfidence: abuse >= 75 ? 1 : 0.75,
        }),
      ];
      if (flag.internal) {
        evidence.push(
          makeCalibrationEvidence({
            id: `${id}_siem`,
            subjectId: id,
            sourceId: "src_internal_siem",
            claimType: "network_telemetry",
            claimValue: "SIEM: suspicious outbound connection",
            signal: "supporting",
            sourceConfidence: 0.92,
          })
        );
      }
      if (flag.mass && abuse === 100) {
        const massCase = caseFromEvidence({ id, indicator, evidence, scope: "external" });
        cases.push({
          ...massCase,
          expectedBucket: "medium",
          expectedScoreRange: [200, 350],
          rationale: "Mass-scanner flagged host with strong abuse reports",
          labelProvenance: "rubric_override",
        });
        continue;
      }
      cases.push(caseFromEvidence({ id, indicator, evidence, scope: flag.internal ? "full" : "external" }));
      if (flag.internal) {
        cases.push(caseFromEvidence({ id: `${id}_ext`, indicator, evidence, scope: "external" }));
      }
    }
  }
  return cases;
}

function feedOnlyCases(): CalibrationCase[] {
  const cases: CalibrationCase[] = [];
  const feeds = [
    { sourceId: "src_mandiant", claimType: "campaign_association" as const, value: "Mandiant: intrusion set infrastructure" },
    { sourceId: "src_recordedfuture", claimType: "campaign_association" as const, value: "RF: high-risk actor infrastructure" },
  ];
  for (const feed of feeds) {
    for (const scope of ["external", "full"] as ScoringScope[]) {
      const id = `syn_feed_${feed.sourceId}_${scope}`;
      const indicator = makeCalibrationIndicator({ id, type: "ip", value: `12.0.0.${feeds.indexOf(feed) + 1}` });
      const evidence = [
        makeCalibrationEvidence({
          id: `${id}_feed`,
          subjectId: id,
          sourceId: feed.sourceId,
          claimType: feed.claimType,
          claimValue: feed.value,
          signal: "supporting",
          sourceConfidence: 0.82,
        }),
      ];
      cases.push(caseFromEvidence({ id, indicator, evidence, scope }));
    }
  }
  return cases;
}

function comboMatrixCases(): CalibrationCase[] {
  const cases: CalibrationCase[] = [];
  const abuseTiers = [0, 50, 75, 100];
  const vtWeak = [
    { m: 0, s: 0, h: 91 },
    { m: 6, s: 1, h: 84 },
    { m: 20, s: 2, h: 69 },
  ];
  const gnTones = ["benign", "suspicious", "malicious"] as const;
  let index = 0;
  for (const abuse of abuseTiers) {
    for (const vt of vtWeak) {
      for (const gn of gnTones) {
        const id = `syn_combo_${index}`;
        index += 1;
        const indicator = makeCalibrationIndicator({
          id,
          type: "ip",
          value: `10.${abuse}.${vt.m}.${gnTones.indexOf(gn)}`,
        });
        const vtSignal =
          vt.m + vt.s === 0 ? "contradicting" : vt.m >= 15 ? "supporting" : "supporting";
        const evidence = [
          makeCalibrationEvidence({
            id: `${id}_abuse`,
            subjectId: id,
            sourceId: "src_abuseipdb",
            claimType: "reputation_assertion",
            claimValue: abuseipdbClaim(abuse, abuse || 0),
            signal: abuse === 0 ? "contradicting" : "supporting",
            sourceConfidence: abuse >= 75 ? 1 : 0.7,
          }),
          makeCalibrationEvidence({
            id: `${id}_vt`,
            subjectId: id,
            sourceId: "src_vt",
            claimType: "reputation_assertion",
            claimValue: vtReputationClaim(vt.m, vt.s, vt.h),
            signal: vtSignal,
            sourceConfidence: vt.m >= 15 ? 0.85 : 0.45,
          }),
          makeCalibrationEvidence({
            id: `${id}_gn`,
            subjectId: id,
            sourceId: "src_greynoise",
            claimType: "greynoise_classification",
            claimValue: greynoiseClaim(gn),
            signal: gn === "malicious" ? "supporting" : gn === "benign" ? "contradicting" : "neutral",
            sourceConfidence: 0.8,
          }),
        ];
        const rubric = deriveMatrixExpectedBucket({
          abusePct: abuse,
          vtMalicious: vt.m,
          vtSuspicious: vt.s,
          vtTotal: vt.m + vt.s + vt.h,
          gnTone: gn,
          scope: "external",
        });
        cases.push({
          id,
          indicator,
          evidence,
          sources: CALIBRATION_SOURCES,
          scope: "external",
          expectedBucket: rubric.bucket,
          expectedScoreRange: rubric.scoreRange,
          rationale: rubric.rationale,
          labelProvenance: "rubric",
        });
      }
    }
  }
  return cases;
}

/** ~367 deterministic synthetic calibration cases. */
export function buildSyntheticCalibrationCorpus(): CalibrationCase[] {
  const grid = abuseVtGridCases();

  return [
    ...vtIpCases(),
    ...abuseipdbCases(),
    ...greynoiseCases(),
    ...domainVtCases(),
    ...hashVtCases(),
    ...multiSourceSplitCases(),
    ...tenantConfirmedCases(),
    ...comboMatrixCases(),
    ...grid,
    ...abuseVtInternalGridCases(),
    ...gnOverlayCases(),
    ...flagVariantCases(),
    ...feedOnlyCases(),
    ...ipFloorRegressionGuards(),
  ];
}
