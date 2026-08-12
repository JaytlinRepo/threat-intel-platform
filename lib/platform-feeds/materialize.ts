import type { Evidence } from "../types";
import { normalizeCveId } from "./cve-id";
import { getCveSnapshot } from "./registry";
import { PLATFORM_SOURCE_IDS } from "./sources";
import type { CvePlatformSnapshot } from "./types";

function evidenceId(kind: "nvd" | "kev" | "epss", cveId: string): string {
  return `ev_plat_${kind}_${cveId.replace(/[^a-zA-Z0-9]+/g, "_")}`;
}

function nvdEvidence(vulnerabilityId: string, snapshot: CvePlatformSnapshot): Evidence | null {
  const nvd = snapshot.nvd;
  if (!nvd) return null;
  const now = new Date().toISOString();
  const severity = nvd.cvssV3Severity ? ` (${nvd.cvssV3Severity})` : "";
  const score = nvd.cvssV3Score != null ? ` CVSS ${nvd.cvssV3Score}${severity}.` : "";
  const vendor =
    nvd.vendorProject && nvd.product ? ` Affects ${nvd.vendorProject} ${nvd.product}.` : "";
  return {
    id: evidenceId("nvd", snapshot.cveId),
    subjectId: vulnerabilityId,
    subjectKind: "vulnerability",
    claimType: "vulnerability_metadata",
    claimValue: `${nvd.description}${score}${vendor}`.trim(),
    sourceId: PLATFORM_SOURCE_IDS.nvd,
    sourceConfidence: 0.88,
    observedAt: nvd.publishedAt ?? now,
    assertedAt: nvd.lastModifiedAt ?? now,
    isTransitive: false,
    chainOfCustody: [{ at: now, by: PLATFORM_SOURCE_IDS.nvd, action: "platform_materialized" }],
    signal: nvd.cvssV3Score != null && nvd.cvssV3Score >= 7 ? "supporting" : "neutral",
  };
}

function kevEvidence(vulnerabilityId: string, snapshot: CvePlatformSnapshot): Evidence | null {
  const kev = snapshot.kev;
  if (!kev) return null;
  const now = new Date().toISOString();
  const ransomware =
    kev.knownRansomwareCampaignUse && kev.knownRansomwareCampaignUse !== "Unknown"
      ? ` Ransomware use: ${kev.knownRansomwareCampaignUse}.`
      : "";
  return {
    id: evidenceId("kev", snapshot.cveId),
    subjectId: vulnerabilityId,
    subjectKind: "vulnerability",
    claimType: "known_exploited",
    claimValue: `CISA KEV — ${kev.vulnerabilityName}. Added ${kev.dateAdded}. ${kev.shortDescription} Required action: ${kev.requiredAction}${ransomware}`,
    sourceId: PLATFORM_SOURCE_IDS.cisaKev,
    sourceConfidence: 0.95,
    observedAt: `${kev.dateAdded}T00:00:00.000Z`,
    assertedAt: now,
    isTransitive: false,
    chainOfCustody: [{ at: now, by: PLATFORM_SOURCE_IDS.cisaKev, action: "platform_materialized" }],
    signal: "supporting",
  };
}

function epssEvidence(vulnerabilityId: string, snapshot: CvePlatformSnapshot): Evidence | null {
  const epss = snapshot.epss;
  if (!epss) return null;
  const now = new Date().toISOString();
  const pct = (epss.percentile * 100).toFixed(1);
  const prob = (epss.epss * 100).toFixed(1);
  return {
    id: evidenceId("epss", snapshot.cveId),
    subjectId: vulnerabilityId,
    subjectKind: "vulnerability",
    claimType: "exploit_probability",
    claimValue: `EPSS ${prob}% probability of exploitation in the next 30 days (${pct}th percentile). Score date ${epss.scoreDate}.`,
    sourceId: PLATFORM_SOURCE_IDS.epss,
    sourceConfidence: 0.75,
    observedAt: `${epss.scoreDate}T00:00:00.000Z`,
    assertedAt: now,
    isTransitive: false,
    chainOfCustody: [{ at: now, by: PLATFORM_SOURCE_IDS.epss, action: "platform_materialized" }],
    signal: epss.epss >= 0.5 ? "supporting" : "neutral",
  };
}

/** Build tenant Evidence rows from platform reference corpora for a tracked vulnerability. */
export function materializeVulnerabilityEvidence(
  vulnerabilityId: string,
  cveId: string
): Evidence[] {
  const snapshot = getCveSnapshot(cveId);
  if (!snapshot) return [];
  return [
    nvdEvidence(vulnerabilityId, snapshot),
    kevEvidence(vulnerabilityId, snapshot),
    epssEvidence(vulnerabilityId, snapshot),
  ].filter((row): row is Evidence => row !== null);
}

/** The reference fact a platform evidence row carries, excluding the two fields
 *  `materializeVulnerabilityEvidence` regenerates from `now` on every call
 *  (`assertedAt`, `chainOfCustody`). Two rows with equal stable content describe
 *  the same corpus snapshot, so the existing row must be preserved rather than
 *  rewritten — keeping evidence append-only with its original materialization
 *  timestamp and chain of custody intact (commitment #2). */
function sameReferenceFact(a: Evidence, b: Evidence): boolean {
  return (
    a.subjectId === b.subjectId &&
    a.subjectKind === b.subjectKind &&
    a.claimType === b.claimType &&
    a.claimValue === b.claimValue &&
    a.sourceId === b.sourceId &&
    a.sourceConfidence === b.sourceConfidence &&
    a.observedAt === b.observedAt &&
    a.signal === b.signal
  );
}

export function mergeVulnerabilityEvidence(
  existing: Evidence[],
  vulnerabilityId: string,
  cveId: string
): { evidence: Evidence[]; created: number; updated: number } {
  const incoming = materializeVulnerabilityEvidence(vulnerabilityId, normalizeCveId(cveId));
  if (incoming.length === 0) return { evidence: existing, created: 0, updated: 0 };

  const existingById = new Map(existing.map((e) => [e.id, e]));
  const platformIds = new Set(incoming.map((e) => e.id));
  const withoutPlatform = existing.filter(
    (e) =>
      !(
        e.subjectId === vulnerabilityId &&
        e.subjectKind === "vulnerability" &&
        (platformIds.has(e.id) || e.id.startsWith("ev_plat_"))
      )
  );

  let created = 0;
  let updated = 0;
  // Idempotent attach: preserve the existing row when the snapshot is unchanged
  // (no assertedAt / chain-of-custody churn), replace only on a real content
  // change. Otherwise every re-materialization — one fires on each vulnerability
  // panel open — rewrote all three rows with a fresh `now`, discarding their
  // original timestamps and forcing a store write.
  const reconciled = incoming.map((row) => {
    const prior = existingById.get(row.id);
    if (!prior) {
      created += 1;
      return row;
    }
    if (sameReferenceFact(prior, row)) return prior;
    updated += 1;
    return row;
  });

  const merged = [...withoutPlatform, ...reconciled];
  return { evidence: merged, created, updated };
}
