// Builds live-enriched calibration cases from reference IOCs + vendor fixture claims.

import { REF } from "../reference-iocs";
import { deriveExpectedBucket, deriveMatrixExpectedBucket } from "./analyst-rubric";
import { claimsToEvidence } from "../enrichment/evidence";
import type { NormalizedClaim } from "../connectors/types";
import { CALIBRATION_NOW, CALIBRATION_SOURCES, makeCalibrationIndicator } from "./fixtures";
import type { CalibrationCase } from "./types";
import type { IndicatorType } from "../types";

export interface LiveIocCandidate {
  type: IndicatorType;
  value: string;
  label: string;
  claims: NormalizedClaim[];
  internalObservation?: boolean;
  isMassScanner?: boolean;
}

function claim(
  partial: Omit<NormalizedClaim, "indicatorType" | "indicatorValue" | "observedAt" | "assertedAt">
): NormalizedClaim {
  return {
    ...partial,
    indicatorType: "ip",
    indicatorValue: "",
    observedAt: CALIBRATION_NOW,
    assertedAt: CALIBRATION_NOW,
  };
}

/** ~120 IOC candidates — offline fixture claims shaped like live enrichment. */
export function liveIocCandidates(): LiveIocCandidate[] {
  const ipTemplates: Array<{ value: string; label: string; abuse: number; vtM: number; gn: "benign" | "unknown" | "suspicious" | "malicious" }> = [
    { value: REF.apt29C2, label: "apt29 c2", abuse: 72, vtM: 12, gn: "malicious" },
    { value: REF.censysScanner, label: "censys", abuse: 8, vtM: 0, gn: "benign" },
    { value: REF.fin7SmishGateway, label: "fin7", abuse: 91, vtM: 16, gn: "malicious" },
    { value: REF.voltStaging, label: "volt", abuse: 64, vtM: 9, gn: "suspicious" },
    { value: REF.falsePositiveDns, label: "google dns", abuse: 0, vtM: 0, gn: "benign" },
    { value: "195.96.139.9", label: "lookup hot", abuse: 100, vtM: 22, gn: "malicious" },
    { value: "so1cool.com", label: "weak vt domain proxy", abuse: 12, vtM: 5, gn: "unknown" },
    { value: "64.62.156.169", label: "weak dissent", abuse: 22, vtM: 4, gn: "unknown" },
    { value: "61.110.31.24", label: "clean ip", abuse: 0, vtM: 0, gn: "benign" },
    { value: "185.220.101.42", label: "tor", abuse: 55, vtM: 8, gn: "suspicious" },
    { value: "104.131.10.5", label: "do scanner", abuse: 5, vtM: 0, gn: "benign" },
    { value: "178.128.228.93", label: "smish", abuse: 78, vtM: 11, gn: "malicious" },
    { value: "45.155.205.18", label: "staging", abuse: 48, vtM: 7, gn: "unknown" },
    { value: "91.121.65.147", label: "abuse high", abuse: 88, vtM: 14, gn: "malicious" },
    { value: "64.62.197.1", label: "shodan", abuse: 10, vtM: 1, gn: "benign" },
    { value: "66.240.236.1", label: "scanner2", abuse: 6, vtM: 0, gn: "unknown" },
  ];

  const ips = ipTemplates.flatMap((entry, templateIndex) =>
    [0, 1, 2, 3, 4, 5].map((variant) => ({
      ...entry,
      value: variant === 0 ? entry.value : `203.0.${templateIndex}.${variant}`,
      label: variant === 0 ? entry.label : `${entry.label} v${variant}`,
      abuse: Math.max(0, Math.min(100, entry.abuse + (variant % 3) * 7 - 7)),
      vtM: Math.max(0, Math.min(40, entry.vtM + (variant % 2) * 3)),
    }))
  );

  const domains = [
    { value: REF.nobeliumPhishDomain, label: "ms login", vtM: 18 },
    { value: REF.provisionalDomain, label: "example", vtM: 0 },
    { value: REF.pdfLureDomain, label: "eicar", vtM: 3 },
    { value: "solcool.com", label: "weak vt", vtM: 5 },
  ];

  const hashes = [
    { value: REF.eicarSha256, label: "eicar", vtM: 2 },
    {
      value: "84c82835a5d21bbcf75a61709d5ab7f0a8da5c0d84eaa966c8855368d624a1cc",
      label: "wannacry",
      vtM: 45,
    },
    {
      value: "453e8b1adf2529aaccb0c591b1bf91a6ee3b37462993278aebecd86d27aedb4b",
      label: "icedid",
      vtM: 28,
    },
  ];

  const ipCandidates: LiveIocCandidate[] = ips.flatMap((entry, index) => {
    const claims: NormalizedClaim[] = [
      claim({
        externalId: `abuseipdb:live:${index}`,
        claimType: "reputation_assertion",
        claimSummary: `AbuseIPDB: ${entry.abuse}% abuse confidence · ${Math.max(1, entry.abuse)} reports (90d)`,
        signal: entry.abuse === 0 ? "contradicting" : "supporting",
        sourceConfidence: entry.abuse >= 75 ? 1 : 0.75,
      }),
      claim({
        externalId: `virustotal:live:${index}`,
        claimType: "reputation_assertion",
        claimSummary: `VirusTotal: ${entry.vtM} malicious · 1 suspicious · ${90 - entry.vtM} harmless (91 engines)`,
        signal: entry.vtM === 0 ? "contradicting" : "supporting",
        sourceConfidence: entry.vtM >= 15 ? 0.85 : 0.45,
      }),
      claim({
        externalId: `greynoise:live:${index}`,
        claimType: "greynoise_classification",
        claimSummary: `GreyNoise: ${entry.gn} · internet noise · last seen 2026-06-15`,
        signal: entry.gn === "malicious" ? "supporting" : entry.gn === "benign" ? "contradicting" : "neutral",
        sourceConfidence: 0.82,
      }),
    ];
    return [{
      type: "ip" as const,
      value: entry.value,
      label: entry.label,
      claims: claims.map((c) => ({ ...c, indicatorType: "ip" as const, indicatorValue: entry.value })),
      isMassScanner: entry.gn === "benign" && entry.abuse < 10,
    }];
  });

  const domainCandidates: LiveIocCandidate[] = domains.map((entry, index) => ({
    type: "domain",
    value: entry.value,
    label: entry.label,
    claims: [
      {
        ...claim({
          externalId: `virustotal:live:domain:${index}`,
          claimType: "reputation_assertion",
          claimSummary: `VirusTotal: ${entry.vtM} malicious · 1 suspicious · ${86 - entry.vtM} harmless (91 engines)`,
          signal: entry.vtM === 0 ? "contradicting" : "supporting",
          sourceConfidence: entry.vtM >= 15 ? 0.85 : 0.45,
        }),
        indicatorType: "domain",
        indicatorValue: entry.value,
      },
    ],
  }));

  const hashCandidates: LiveIocCandidate[] = hashes.map((entry, index) => ({
    type: "hash_sha256",
    value: entry.value,
    label: entry.label,
    claims: [
      {
        ...claim({
          externalId: `virustotal:live:hash:${index}`,
          claimType: "reputation_assertion",
          claimSummary: `VirusTotal: ${entry.vtM} malicious · 1 suspicious · ${60 - entry.vtM} harmless (63 engines)`,
          signal: "supporting",
          sourceConfidence: 0.9,
        }),
        indicatorType: "hash_sha256",
        indicatorValue: entry.value,
      },
    ],
  }));

  return [...ipCandidates, ...domainCandidates, ...hashCandidates];
}

export function buildLiveCalibrationCases(limit = 100): CalibrationCase[] {
  const cases: CalibrationCase[] = [];
  for (const [index, candidate] of liveIocCandidates().entries()) {
    if (cases.length >= limit) break;
    const id = `live_${candidate.type}_${index}`;
    const indicator = makeCalibrationIndicator({
      id,
      type: candidate.type,
      value: candidate.value,
      internalObservation: candidate.internalObservation ?? false,
      isMassScanner: candidate.isMassScanner ?? false,
    });
    const evidence = claimsToEvidence(candidate.claims, id, (c) => {
      const prefix = c.externalId.split(":")[0];
      if (prefix === "virustotal") return "virustotal";
      if (prefix === "abuseipdb") return "abuseipdb";
      return "greynoise";
    }).map((ev) => ({
      ...ev,
      observedAt: CALIBRATION_NOW,
      assertedAt: CALIBRATION_NOW,
    }));

  const abuseMatch = evidence.find((ev) => /AbuseIPDB:/i.test(ev.claimValue));
  const vtMatch = evidence.find((ev) => /VirusTotal:/i.test(ev.claimValue));
  const gnMatch = evidence.find((ev) => /GreyNoise:/i.test(ev.claimValue));
  const abusePct = abuseMatch ? Number(abuseMatch.claimValue.match(/(\d+)%/)?.[1] ?? 0) : 0;
  const vtStats = vtMatch?.claimValue.match(/VirusTotal:\s*(\d+)\s*malicious/) ;
  const vtM = vtStats ? Number(vtStats[1]) : 0;
  const gnTone =
    gnMatch && /benign/i.test(gnMatch.claimValue)
      ? "benign"
      : gnMatch && /malicious/i.test(gnMatch.claimValue)
        ? "malicious"
        : gnMatch && /suspicious/i.test(gnMatch.claimValue)
          ? "suspicious"
          : "unknown";

    const rubric =
      candidate.type === "ip"
        ? deriveMatrixExpectedBucket({
            abusePct,
            vtMalicious: vtM,
            vtSuspicious: 1,
            vtTotal: 91,
            gnTone,
            scope: "external",
          })
        : deriveExpectedBucket({
            indicator,
            evidence,
            sources: CALIBRATION_SOURCES,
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
      rationale: `Live snapshot: ${candidate.label}`,
      // "Live" is a value-provenance label only: the IOC VALUES are real, but the
      // evidence is fixture-shaped and the LABEL is rubric-derived. Not observed.
      labelProvenance: "rubric",
    });
  }
  return cases;
}
