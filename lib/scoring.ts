import {
  DEFAULT_SCORING_PARAMS,
  getScoringParams,
  snapshotScoringParams,
  withScoringParams,
  type ScoringParams,
} from "./scoring-params";
// Layer 1: per-evidence contribution. Layer 2: independence-weighted aggregation.
// Layer 3: verdict assembly with completeness adjustment.

import {
  hashEvidenceCoefficient,
  hashReputationWeightMultiplier,
  HASH_EXTERNAL_EXPECTED_EVIDENCE,
} from "./scoring-hash";
import {
  ipEvidenceCoefficient,
  ipReputationWeightMultiplier,
  ipCorroborationDepth,
} from "./scoring-ip";
import { domainReputationWeightMultiplier } from "./scoring-domain";
import { assessCorroboration } from "./scoring-corroboration";
import { applySourceConsensusToEvidenceDelta } from "./scoring-consensus";
import { hasTenantThreatSignal, vendorEvidenceWeight, filterExternalScoringEvidence } from "./scoring-signals";
import { CURATED_FEED_RELIABILITY } from "./scoring-benign-consensus";
import { isExternallyUnobservableForScoring } from "./ip-classification";
import { refreshVtReputationEvidence } from "./vt-reputation";
import { attributesOnlyToVictimInfra } from "./malware-family-infra";
import { classifyDisposition } from "./scoring-disposition";
import { computeTemporalShape } from "./scoring-temporal";
import { computeRemediationSignal } from "./scoring-remediation";
import { computeEntityLegitimacy } from "./scoring-legitimacy";
import {
  applyMassScannerCeiling,
  applyKnownInfraCeiling,
  applyTorExitCeiling,
  applyBenignConsensusAdjustments,
  applyDropperUrlFloor,
  applyAuthoritativeFloors,
  applyMaliciousEvidenceFloor,
  applyIpMaliciousReputationFloor,
  applyIpCorroboratedReputationFloor,
  applyFailedDispositionDampener,
  SCORE_FLOOR_MEDIUM,
  SCORE_FLOOR_HIGH,
  SCORE_FLOOR_CRITICAL,
} from "./scoring-assembly-adjustments";
import { describeEvidenceContribution } from "./verdict-display";
import type {
  AggregationBreakdown,
  AggregationDimension,
  AssemblyBreakdown,
  ClaimType,
  Evidence,
  Indicator,
  Source,
  Verdict,
  VerdictFactor,
  Bucket,
  IndicatorType,
} from "./types";

export { SCORE_FLOOR_MEDIUM, SCORE_FLOOR_HIGH, SCORE_FLOOR_CRITICAL };
// Score scale — verdict scores run 0..1000 in four buckets (low → critical).
// Indicators start at 0; supporting evidence builds the score upward. Absence of
// evidence is "no demonstrated threat," not neutral suspicion.
export const SCORE_MIN = 0;
export const SCORE_MAX = 1000;
export const SCORE_BASE = 0;
export const SCORE_MASS_SCANNER_CEILING = DEFAULT_SCORING_PARAMS.massScannerCeiling;

/** Widens the uncertainty band when expected evidence types are missing. */
export const COMPLETENESS_UNCERTAINTY_SCALE = 220;

/** A supporting `malware_association` from a source at least this reliable is a
 *  curated threat-feed attribution (abuse.ch/ThreatFox 0.72, Mandiant, MISP, RF),
 *  not a crowd pulse — credible enough to corroborate a weak-band minority VT
 *  detection. */
const CURATED_MALWARE_ATTRIBUTION_RELIABILITY = CURATED_FEED_RELIABILITY;

/** Structured-attribution claim types — a named-family / campaign / technique link
 *  is a real threat attribute regardless of the source's detection grade. */
const STRUCTURED_ATTRIBUTION_CLAIMS = new Set<ClaimType>([
  "malware_association",
  "campaign_association",
  "ttp_observation",
]);

/** Explicit structured-attribution markers the OTX connector packs into a
 *  reputation summary — a NAMED adversary, an ATT&CK technique, or a malware
 *  family (see alienvault-otx.ts). These ride on `neutral` OTX rows, so they are
 *  invisible to the raw score; matched here so attribute presence can corroborate
 *  a vendor detection. Deliberately specific (a value must follow the marker) so a
 *  bare keyword never trips it. */
const OTX_ATTRIBUTION_MARKER_RE = /\badversary:\s*\S|ATT&CK:\s*T\d|\bmalware:\s*\S/i;

/** An OTX row that carries a community false-positive flag (stamped by the OTX
 *  connector as OTX_FALSE_POSITIVE_MARKER). Such a pulse's threat markers must NOT
 *  corroborate a weak vendor detection — the community explicitly pushed back. */
const OTX_FALSE_POSITIVE_MARKER_RE = /community false-positive flags/i;

/**
 * True when the evidence set carries structured threat attribution — a named
 * malware family, adversary, campaign, or ATT&CK technique — from ANY source,
 * including a community OTX pulse.
 *
 * Presence of such an attribute is CORROBORATION: it lifts a weak vendor
 * detection out of noise (ip/domain/url), and for file hashes it is a modest
 * standalone signal (a hash is the artifact — a benign file's digest does not
 * appear in a campaign's attribution). It is NEVER a standalone verdict for
 * shared-infrastructure types: an IP/domain/url with attribution but no vendor
 * detection stays low, because a busy VPN swept into a C2 pulse must not be
 * convicted on prevalence alone.
 *
 * Victim-versus-operator sign flip: for an apex-domain / URL subject, an
 * attribution whose ONLY named family operates on COMPROMISED legitimate hosts
 * (Gootloader, Magecart, SocGholish, …) does NOT corroborate. Such a family's
 * artifact lives at a path on a hijacked site; the domain is the casualty, not
 * the adversary's infrastructure, so "associated with Gootloader" is evidence of
 * victimhood, not maliciousness. The flip is scoped to domain/url (a hash IS the
 * artifact; an IP association is handled elsewhere) and only fires when the family
 * is confidently victim-model with no operator/phase-dependent family also present.
 */
export function hasStructuredThreatAttribution(
  evidence: Evidence[],
  subjectType?: IndicatorType
): boolean {
  const victimInfraSubject = subjectType === "domain" || subjectType === "url";
  return evidence.some((ev) => {
    if (ev.signal === "contradicting") return false;
    // Victim-infra sign flip: on a domain/url, an attribution to a family that
    // only operates on compromised legitimate hosts is not corroboration — it
    // points at the host being a victim, not adversary infrastructure.
    if (victimInfraSubject && attributesOnlyToVictimInfra(ev.claimValue)) {
      return false;
    }
    if (STRUCTURED_ATTRIBUTION_CLAIMS.has(ev.claimType)) return true;
    // Marker-based (OTX) attribution rides on neutral rows. An explicit community
    // false-positive flag on the same pulse is real pushback — never let its threat
    // markers corroborate a weak vendor detection.
    if (OTX_FALSE_POSITIVE_MARKER_RE.test(ev.claimValue)) return false;
    return OTX_ATTRIBUTION_MARKER_RE.test(ev.claimValue);
  });
}

// Inherent claim weight — different evidence types carry different weight.
const CLAIM_WEIGHTS: Record<ClaimType, number> = {
  human_analyst_assertion: 18,
  document_reference: 0, // provenance only — does not move the score
  sandbox_detonation: 22,
  yara_match: 20,
  sigma_match: 16,
  network_telemetry: 24, // internal observation — heavily weighted
  ttp_observation: 14,
  campaign_association: 12,
  malware_association: 16,
  infrastructure_overlap: 8, // transitive-leaning
  victimology: 10,
  reputation_assertion: 9, // AV-aggregator consensus; vendor rows still discounted in Layer 1
  community_reputation: 5, // soft crowd sentiment — never replaces engine reputation_assertion
  greynoise_classification: 12, // external context; tenant telemetry can outweigh
  passive_dns: 4,
  resolution: 3,
  whois_record: 3,
  tls_observation: 5,
  vulnerability_metadata: 10,
  known_exploited: 24,
  exploit_probability: 14,
  corpus_membership: 11, // Class A list hit — snapshot-attributed
  corpus_absence: 0, // attributable absence — completeness, not score movement
};

// Claim-type-specific recency decay half-lives in days.
const RECENCY_HALF_LIFE: Record<ClaimType, number> = {
  network_telemetry: 14,
  sandbox_detonation: 60,
  yara_match: 365,
  sigma_match: 90,
  human_analyst_assertion: 180,
  document_reference: 365,
  ttp_observation: 365,
  campaign_association: 365,
  malware_association: 365,
  infrastructure_overlap: 90,
  victimology: 365,
  reputation_assertion: 21,
  community_reputation: 14,
  greynoise_classification: 30,
  passive_dns: 30,
  resolution: 30,
  whois_record: 180,
  tls_observation: 30,
  vulnerability_metadata: 180,
  known_exploited: 90,
  exploit_probability: 14,
  corpus_membership: 7,
  corpus_absence: 7,
};

/** Which searchable family half-life scale (if any) stretches a claim type's decay.
 *  Only the families the re-fit tunes are listed; every other claim type decays at
 *  its RECENCY_HALF_LIFE verbatim (scale 1). The scales default to 1 (no-op), so this
 *  map is inert until a re-fit sets a family scale ≠ 1. See scoring-params.ts. */
const HALF_LIFE_SCALE_KEY: Partial<
  Record<ClaimType, "reputationHalfLifeScale" | "telemetryHalfLifeScale" | "detonationHalfLifeScale">
> = {
  reputation_assertion: "reputationHalfLifeScale",
  community_reputation: "reputationHalfLifeScale",
  network_telemetry: "telemetryHalfLifeScale",
  greynoise_classification: "telemetryHalfLifeScale",
  passive_dns: "telemetryHalfLifeScale",
  resolution: "telemetryHalfLifeScale",
  tls_observation: "telemetryHalfLifeScale",
  sandbox_detonation: "detonationHalfLifeScale",
};

// Expected evidence schema per indicator type — drives completeness (§4.3).
export const EXPECTED_EVIDENCE: Record<IndicatorType, ClaimType[]> = {
  ip: [
    "passive_dns",
    "whois_record",
    "tls_observation",
    "reputation_assertion",
    "greynoise_classification",
    "network_telemetry",
    "human_analyst_assertion",
  ],
  domain: [
    "resolution",
    "whois_record",
    "tls_observation",
    "reputation_assertion",
    "passive_dns",
    "network_telemetry",
    "human_analyst_assertion",
  ],
  url: [
    "resolution",
    "reputation_assertion",
    "sandbox_detonation",
    "network_telemetry",
    "human_analyst_assertion",
  ],
  hash_sha256: [
    "sandbox_detonation",
    "yara_match",
    "reputation_assertion",
    "malware_association",
    "human_analyst_assertion",
  ],
  hash_md5: [
    "sandbox_detonation",
    "reputation_assertion",
    "malware_association",
    "human_analyst_assertion",
  ],
  email: ["reputation_assertion", "human_analyst_assertion", "ttp_observation"],
};

/** Completeness schema when only external intelligence is available (IDE lookups). */
export const EXTERNAL_EXPECTED_EVIDENCE: Record<IndicatorType, ClaimType[]> = Object.fromEntries(
  Object.entries(EXPECTED_EVIDENCE).map(([type, claims]) => [
    type,
    claims.filter((claim) => claim !== "human_analyst_assertion"),
  ])
) as Record<IndicatorType, ClaimType[]>;

// Hashes: external enrichment is reputation-first — don't penalize missing sandbox/yara.
EXTERNAL_EXPECTED_EVIDENCE.hash_sha256 = HASH_EXTERNAL_EXPECTED_EVIDENCE;
EXTERNAL_EXPECTED_EVIDENCE.hash_md5 = HASH_EXTERNAL_EXPECTED_EVIDENCE;

export type ScoringScope = "full" | "external";

function recencyMultiplier(observedAt: string, claimType: ClaimType, now: Date): number {
  const observed = new Date(observedAt).getTime();
  // Clamp age at 0. `observedAt` is the source's own first/last-seen; vendor clock
  // skew or a "last seen" stamped slightly ahead of our scoring instant would make
  // `days` negative, and `Math.pow(0.5, negative) > 1` would silently AMPLIFY the
  // row above a fresh observation (and, depending on its sign, deflate or inflate
  // the verdict) — a future-date artifact that masks the real measurement. Clamping
  // treats a future `observedAt` as freshest (multiplier 1.0), never amplified.
  // Mirrors the Math.max(0, …) clamp in computeTemporalShape. NOTE: this is the
  // observedAt recency axis only — the as-of REPLAY boundary is enforced separately
  // on assertedAt in selectActiveEvidence, so this clamp does not weaken replay.
  const days = Math.max(0, (now.getTime() - observed) / (1000 * 60 * 60 * 24));
  const baseHalfLife = RECENCY_HALF_LIFE[claimType] ?? 90;
  // Family scale (default 1 = no-op) stretches the half-life for the re-fit-tuned
  // families; >1 slows decay, <1 speeds it. A masking hazard for fresh over-scoring
  // (see reputationHalfLifeScale doc) — the age-distribution harness is what guards it.
  const scaleKey = HALF_LIFE_SCALE_KEY[claimType];
  const scale = scaleKey ? getScoringParams()[scaleKey] : 1;
  const halfLife = baseHalfLife * scale;
  // Exponential decay; floor at 0.1 so very old evidence doesn't vanish entirely.
  return Math.max(0.1, Math.pow(0.5, days / halfLife));
}

/** Cross-claim context for a single contribution — signals about the rest of the
 *  indicator's evidence that legitimately change how one claim is weighted. */
export interface ContributionContext {
  /** A supporting `malware_association` from a curated feed (reliability ≥ 0.7)
   *  corroborates an otherwise weak-band minority VT detection. */
  curatedMalwareAttribution?: boolean;
  /** Broader attribute corroboration — structured threat attribution (named
   *  family / adversary / campaign / ATT&CK) is present in the evidence set, from
   *  ANY source including a community OTX pulse. Like `curatedMalwareAttribution`
   *  it only lifts an EXISTING weak vendor detection, never a bare attribute. */
  attributeCorroboration?: boolean;
  /** Count of INDEPENDENT strong malicious dimensions in the evidence set (distinct
   *  vendor families: strong VT, AbuseIPDB ≥75%, GreyNoise-malicious, curated
   *  malware_association, OpenPhish/GSB verdict). The scored row is itself one
   *  dimension. See scoring-corroboration.ts. */
  independentStrongDimensions?: number;
  /** True when the evidence clears the independent-dimension corroboration
   *  threshold: 2 independent STRONG dims OR 3 independent MODERATE-or-above dims
   *  (`assessCorroboration`). The strong-single-vendor multiplier applies in FULL
   *  only when this (or attribute corroboration) holds; a lone strong vendor is
   *  gated down to `loneStrongVendorMultiplier`. Weighted by independence dimension,
   *  not by vendor/engine/report count. See scoring-corroboration.ts. */
  corroborated?: boolean;
}

// Layer 1: signed contribution for one evidence record.
export function computeContribution(
  ev: Evidence,
  source: Source | undefined,
  now: Date = new Date(),
  scope: ScoringScope = "full",
  indicatorType?: IndicatorType,
  context?: ContributionContext
): VerdictFactor {
  // Evidence may reference a sourceId not yet in the tenant catalog (partial
  // hydrate, reseed, or vendor attach before Source rows exist). Never throw —
  // inventory_search / Workbench list share this path.
  const resolved = source ?? missingSourceStub(ev.sourceId);
  const baseWeight = CLAIM_WEIGHTS[ev.claimType] ?? 5;
  const recency = recencyMultiplier(ev.observedAt, ev.claimType, now);
  const reliability = resolved.reliability;
  // Victim-infra sign flip (Layer 1): on a domain/url subject, a structured
  // attribution (malware/campaign/technique) whose named family ONLY operates on
  // compromised legitimate hosts (Gootloader, Magecart, …) is evidence of
  // victimhood, not maliciousness — so it contributes nothing to the malicious
  // score. Scoped to attribution claim types: a vendor's own reputation detection
  // still stands regardless of the family it names.
  const victimInfraAttribution =
    (indicatorType === "domain" || indicatorType === "url") &&
    ev.signal === "supporting" &&
    STRUCTURED_ATTRIBUTION_CLAIMS.has(ev.claimType) &&
    attributesOnlyToVictimInfra(ev.claimValue);
  const direction = victimInfraAttribution
    ? 0
    : ev.signal === "supporting"
      ? 1
      : ev.signal === "contradicting"
        ? -1
        : 0;
  const transitivePenalty = ev.isTransitive ? 0.4 : 1.0;
  const sourceConfidence = ev.sourceConfidence;
  const externalOnly = scope === "external";
  const hashWeightMultiplier =
    indicatorType != null
      ? hashReputationWeightMultiplier(indicatorType, ev, scope)
      : 1;
  const ipWeightMultiplier =
    indicatorType != null
      ? ipReputationWeightMultiplier(indicatorType, ev, scope, {
          attributeCorroboration: context?.attributeCorroboration ?? false,
          corroborated: context?.corroborated ?? false,
        })
      : 1;
  const domainWeightMultiplier =
    indicatorType != null
      ? domainReputationWeightMultiplier(indicatorType, ev, scope, {
          attributeCorroboration: context?.attributeCorroboration ?? false,
          corroborated: context?.corroborated ?? false,
        })
      : 1;

  const contribution =
    direction *
    baseWeight *
    reliability *
    recency *
    transitivePenalty *
    sourceConfidence *
    vendorEvidenceWeight(ev, resolved, { externalOnly }) *
    hashWeightMultiplier *
    ipWeightMultiplier *
    domainWeightMultiplier;

  return {
    evidenceId: ev.id,
    claimType: ev.claimType,
    sourceId: ev.sourceId,
    contribution,
    weight: baseWeight,
    recencyMultiplier: recency,
    explanation: describeEvidenceContribution(ev, resolved, contribution),
  };
}

/** Neutral stub when evidence.sourceId is absent from the tenant Source map. */
function missingSourceStub(sourceId: string): Source {
  return {
    id: sourceId,
    name: sourceId.startsWith("src_") ? sourceId.slice(4).replace(/_/g, " ") : "Unknown source",
    category: "open_source",
    reliability: 0.5,
    agreementWith: {},
    independentDimension: `missing:${sourceId}`,
    description: "Source catalog entry missing for this evidence row.",
  };
}

/**
 * Evidence eligible for scoring — matches source-agreement semantics:
 * drop superseded/expired claims, then keep each source's latest assertion
 * per claim type. Keying by (source, claimType) — not source alone — is
 * deliberate: multi-claim vendors like VirusTotal emit several claim types in
 * one pull (reputation_assertion + community_reputation + network_telemetry +
 * passive_dns), and collapsing to a single row per source would silently drop
 * the decisive reputation signal whenever a neutral record happened to be
 * asserted later.
 *
 * Equal `assertedAt` ties break by higher sourceConfidence, then lexicographic
 * evidence id, so input order never changes which row wins.
 */
export function selectScoringEvidence(
  indicatorId: string,
  evidence: Evidence[],
  now: Date = new Date()
): Evidence[] {
  return collapseActiveEvidenceForScoring(selectActiveEvidence(indicatorId, evidence, now));
}

/** Latest-per-(source, claimType) collapse over an already-active evidence set. */
export function collapseActiveEvidenceForScoring(active: Evidence[]): Evidence[] {
  const latestBySourceClaim = new Map<string, Evidence>();
  for (const ev of active) {
    const key = `${ev.sourceId}::${ev.claimType}`;
    const prev = latestBySourceClaim.get(key);
    if (!prev || scoringEvidenceWinsTie(ev, prev)) {
      latestBySourceClaim.set(key, ev);
    }
  }

  return [...latestBySourceClaim.values()].sort((a, b) => a.id.localeCompare(b.id));
}

/** True when `candidate` should replace `incumbent` for the same (source, claimType). */
function scoringEvidenceWinsTie(candidate: Evidence, incumbent: Evidence): boolean {
  const candidateAt = new Date(candidate.assertedAt).getTime();
  const incumbentAt = new Date(incumbent.assertedAt).getTime();
  if (candidateAt !== incumbentAt) return candidateAt > incumbentAt;
  if (candidate.sourceConfidence !== incumbent.sourceConfidence) {
    return candidate.sourceConfidence > incumbent.sourceConfidence;
  }
  return candidate.id.localeCompare(incumbent.id) < 0;
}

/**
 * Active evidence at `now` — as-of replay filter WITHOUT the latest-per-(source,
 * claimType) collapse: drop future assertions, non-indicator subjects, other
 * indicators, expired (`validUntil`), retracted (`retractedAt`), and superseded
 * claims. Multiple rows of the same claim type from one source are all kept.
 *
 * Callers that need the decisive one-row-per-signal set use selectScoringEvidence
 * (which collapses on top of this). Callers that legitimately need EVERY active row
 * of a repeating claim type — e.g. the AbuseIPDB report-row disposition fallback,
 * which reads many `human_analyst_assertion` rows the collapse would drop to one —
 * use this directly, and still get supersession/retraction honored.
 */
export function selectActiveEvidence(
  indicatorId: string,
  evidence: Evidence[],
  now: Date = new Date()
): Evidence[] {
  // `now` is the as-of instant for replay: ignore later assertions/retractions,
  // and only honor supersession edges from claims that are still active at
  // this time (expired/retracted superseders revive their predecessors).
  const asOfMs = now.getTime();
  const candidates: Evidence[] = [];
  for (const ev of evidence) {
    if (new Date(ev.assertedAt).getTime() > asOfMs) continue;
    if (ev.subjectKind !== "indicator") continue;
    if (ev.subjectId !== indicatorId) continue;
    if (ev.validUntil && new Date(ev.validUntil).getTime() < asOfMs) continue;
    if (ev.retractedAt && new Date(ev.retractedAt).getTime() <= asOfMs) continue;
    candidates.push(ev);
  }

  const superseded = new Set<string>();
  for (const ev of candidates) {
    if (ev.supersedes) superseded.add(ev.supersedes);
  }

  return candidates.filter((ev) => !superseded.has(ev.id));
}

function uncertaintyWithCompleteness(
  baseUncertainty: number,
  completeness: number,
  score: number
): number {
  // Taper widening when the score is decisive — sparse enrichment should not
  // inflate uncertainty on clearly malicious (or clearly benign) verdicts.
  const distanceFromNeutral = Math.abs(score - SCORE_BASE) / SCORE_MAX;
  const ambiguityFactor = 1 - Math.min(1, distanceFromNeutral * 1.2);
  const bonus = (1 - completeness) * COMPLETENESS_UNCERTAINTY_SCALE * ambiguityFactor;
  return Math.min(500, baseUncertainty + bonus);
}

/** Declared correlation between two sources from the §4.2 agreementWith matrix,
 *  read symmetrically (either source may name the other). 0 when uncorrelated. */
function pairCorrelation(a: string, b: string, sources: Record<string, Source>): number {
  if (a === b) return 0;
  const ab = sources[a]?.agreementWith?.[b] ?? 0;
  const ba = sources[b]?.agreementWith?.[a] ?? 0;
  return Math.max(0, Math.min(1, Math.max(ab, ba)));
}

/** Strongest declared correlation between any source in one dimension and any in
 *  another — how much the two dimensions echo each other's upstream reporting. */
function maxPairCorrelation(
  aSourceIds: string[],
  bSourceIds: string[],
  sources: Record<string, Source>
): number {
  let max = 0;
  for (const a of aSourceIds) {
    for (const b of bSourceIds) {
      const c = pairCorrelation(a, b, sources);
      if (c > max) max = c;
    }
  }
  return max;
}

// Layer 2: aggregate with independence weighting — discounts correlated sources.
// Returns full per-dimension breakdown so the UI can show what got collapsed and why.
function aggregate(factors: VerdictFactor[], sources: Record<string, Source>): {
  uncertainty: number;
  breakdown: AggregationBreakdown;
} {
  if (factors.length === 0) {
    return {
      uncertainty: 500,
      breakdown: {
        dimensions: [],
        effectiveN: 0,
        rawN: 0,
        disagreement: 0,
        weightedTotal: 0,
        naiveTotal: 0,
      },
    };
  }

  // Group by independent dimension. Each dimension contributes once at full weight,
  // additional sources in the same dimension contribute at diminishing weight.
  const byDimension: Record<string, VerdictFactor[]> = {};
  for (const f of factors) {
    const src = sources[f.sourceId];
    const dim = src?.independentDimension ?? f.sourceId;
    (byDimension[dim] ||= []).push(f);
  }

  // Per-dimension raw aggregate (within-dimension geometric discount only). The
  // cross-dimension correlation discount is applied in a second pass below.
  interface RawDimension {
    dimension: string;
    factors: number;
    topContribution: number;
    discountedTotal: number;
    effectiveN: number;
    /** Source ids that fell in this dimension — used for correlation lookup. */
    sourceIds: string[];
  }
  const raw: RawDimension[] = [];
  for (const [dim, group] of Object.entries(byDimension)) {
    const sorted = [...group].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
    let discountedTotal = 0;
    let dimEffectiveN = 0;
    sorted.forEach((f, idx) => {
      const discount = idx === 0 ? 1 : Math.pow(0.5, idx); // 1.0, 0.5, 0.25, ...
      discountedTotal += f.contribution * discount;
      dimEffectiveN += discount;
    });
    raw.push({
      dimension: dim,
      factors: group.length,
      topContribution: sorted[0].contribution,
      discountedTotal,
      effectiveN: dimEffectiveN,
      sourceIds: group.map((f) => f.sourceId),
    });
  }

  // Cross-dimension de-corroboration: two feeds that trace to the same upstream
  // reporting (declared via Source.agreementWith) are one vote, not two. Process
  // MALICIOUS-direction dimensions strongest-first; each subsequent one is
  // discounted by (1 − maxCorrelation) against the stronger same-direction
  // dimensions already counted. Gated to positive (malicious) contributions ONLY,
  // so this can only ever LOWER a score — never lift a benign one by thinning its
  // clean corroboration. The strongest dimension is always the full-weight anchor.
  const strongestFirst = [...raw].sort(
    (a, b) => Math.abs(b.discountedTotal) - Math.abs(a.discountedTotal)
  );
  const acceptedMalicious: RawDimension[] = [];
  const dimensions: AggregationDimension[] = [];
  let weightedTotal = 0;
  let effectiveN = 0;
  for (const d of strongestFirst) {
    let correlationDiscount = 0;
    if (d.discountedTotal > 0) {
      for (const prior of acceptedMalicious) {
        correlationDiscount = Math.max(
          correlationDiscount,
          maxPairCorrelation(d.sourceIds, prior.sourceIds, sources)
        );
      }
      acceptedMalicious.push(d);
    }
    const keep = 1 - correlationDiscount;
    const discountedTotal = d.discountedTotal * keep;
    const dimEffectiveN = d.effectiveN * keep;
    dimensions.push({
      dimension: d.dimension,
      factors: d.factors,
      topContribution: d.topContribution,
      discountedTotal,
      effectiveN: dimEffectiveN,
      ...(correlationDiscount > 0 ? { correlationDiscount } : {}),
    });
    weightedTotal += discountedTotal;
    effectiveN += dimEffectiveN;
  }
  // Order dimensions by absolute impact so the strongest signal renders first.
  dimensions.sort((a, b) => Math.abs(b.discountedTotal) - Math.abs(a.discountedTotal));

  const naiveTotal = factors.reduce((s, f) => s + f.contribution, 0);
  const disagreement = computeDisagreement(factors);
  const uncertainty = Math.max(
    50,
    Math.min(450, (30 / Math.sqrt(Math.max(1, effectiveN)) + 15 * disagreement) * 10)
  );

  return {
    uncertainty,
    breakdown: {
      dimensions,
      effectiveN,
      rawN: factors.length,
      disagreement,
      weightedTotal,
      naiveTotal,
    },
  };
}

function computeDisagreement(factors: VerdictFactor[]): number {
  if (factors.length < 2) return 0;
  const pos = factors.filter((f) => f.contribution > 0).reduce((s, f) => s + f.contribution, 0);
  const neg = Math.abs(factors.filter((f) => f.contribution < 0).reduce((s, f) => s + f.contribution, 0));
  const total = pos + neg;
  if (total === 0) return 0;
  // Maximum disagreement = 1 when pos === neg.
  return Math.min(pos, neg) / total;
}

// Layer 3: verdict assembly with completeness adjustment.
export interface VerdictOptions {
  /** Assembly-layer bonus when indicator is linked to KEV / exploitation CVE context. */
  cveScoreBonus?: number;
  /**
   * Which evidence the score is computed from. Defaults to "external":
   * community/vendor enrichment only — used by Lookup (IDE) and any surface
   * that must stay tenant-blind.
   *
   * Enterprise inventory scoring should prefer `computeIndicatorVerdict`, which
   * auto-selects "full" when `hasTenantThreatSignal` (internal observation,
   * SIEM/EDR telemetry, analyst assertions) so tenant environment presence
   * folds into the number; otherwise it stays "external". Pass "full" only
   * when you intentionally force tenant-weighted scoring.
   */
  scoringScope?: ScoringScope;
  /**
   * Explicit scoring params for this computation, layered over the defaults.
   * When set, the score is derived from exactly these params (and pinned into
   * the returned Verdict.scoringParams), independent of any global state — this
   * is how a verdict is replayed for audit, or a per-tenant policy is applied.
   * Omit to use the process defaults.
   */
  params?: Partial<ScoringParams>;
}

/**
 * KNOWN DEVIATION — read-time source-id normalization (Direction A).
 *
 * Enterprise tenants store Source PKs PREFIXED as `${tenantId}__src_x`
 * (lib/ops/customer-enrollment.ts). That prefix is load-bearing: the Source PK is
 * `id` alone, globally unique across ALL tenants (prisma/schema.prisma — no
 * composite `(tenantId, id)`), so the prefix is the only uniquifier that lets a
 * second real tenant seed the same vendor catalog without a duplicate-key
 * violation at enrollment. RLS filters row VISIBILITY, but Postgres enforces the
 * PK across the whole table regardless of RLS.
 *
 * BUT connectors write evidence under the BARE `src_x` (evidence.sourceId is never
 * prefixed) and the correlation matrix (seed.ts `agreementWith` /
 * `independentDimension`) is keyed BARE. So in a prefixed tenant, bare-sourceId
 * evidence can't resolve against the prefixed catalog → every row falls into the
 * raw-sourceId fallback dimension (see the `?? f.sourceId` below) → the
 * within-dimension geometric discount AND the cross-source correlation discount
 * both silently read 0 → systemic over-scoring in EVERY non-acme tenant (the
 * correlation model was effectively OFF). Lookup was never affected because it
 * scores off bare `seedSources` directly.
 *
 * This re-keys the catalog by its bare logical id so enterprise scoring resolves
 * the SAME way Lookup already does. It is a no-op on already-bare catalogs (bare
 * ids contain no `__`), so the calibration corpus and Lookup are byte-identical —
 * the only behavior change is for prefixed tenants. Lossless because sources are a
 * fixed global catalog (no tenant authors its own — enrollment is the only write
 * path), so every stored id is deterministically `${tenantId}__<bareCatalogId>`,
 * and the `agreementWith` maps inside each payload were never prefixed.
 *
 * This is a READ-TIME workaround, NOT the real fix. The correct long-term shape is
 * a composite PK `(tenantId, id)` on Source + seeding bare like acme (Direction B,
 * a live-table PK migration). Do NOT "simplify" this away or drop the enrollment
 * prefix without that migration — dropping the prefix breaks enrollment of tenant
 * #2 on a duplicate-key violation.
 */
function bareSourceId(id: string): string {
  const i = id.indexOf("__");
  return i >= 0 ? id.slice(i + 2) : id;
}

export function toBareSourceCatalog(
  sources: Record<string, Source>
): Record<string, Source> {
  const out: Record<string, Source> = {};
  for (const key in sources) {
    const src = sources[key];
    const bareId = bareSourceId(src.id);
    out[bareId] = src.id === bareId ? src : { ...src, id: bareId };
  }
  return out;
}

/**
 * The other half of the schism (see toBareSourceCatalog): a prefixed tenant's
 * EVIDENCE rows are themselves split — the same vendor claim exists twice, once
 * written under the prefixed sourceId (`${tenantId}__src_x`) and once under the
 * bare connector id (`src_x`), because the DB composite key is
 * `(tenantId, sourceId, externalId)` so the two ids persist as distinct rows.
 * Normalizing only the catalog can't merge them — the dimension key is
 * `evidence.sourceId` — so we also fold each evidence row's sourceId to its bare
 * logical id. Both copies then resolve to the SAME independence dimension, where
 * the within-dimension geometric discount collapses the echo (the correlation
 * model treats duplicate feeds as correlated, not as independent votes).
 * No-op on bare-only evidence (Lookup, calibration corpus).
 */
function toBareEvidenceSourceIds(evidence: Evidence[]): Evidence[] {
  let changed = false;
  const out = evidence.map((ev) => {
    const bareId = bareSourceId(ev.sourceId);
    if (bareId === ev.sourceId) return ev;
    changed = true;
    return { ...ev, sourceId: bareId };
  });
  return changed ? out : evidence;
}

export function computeVerdict(
  indicator: Indicator,
  evidence: Evidence[],
  sources: Record<string, Source>,
  now: Date = new Date(),
  options?: VerdictOptions
): Verdict {
  // Normalize a prefixed enterprise catalog AND its split evidence to bare logical
  // ids so echoing feeds collapse into one dimension and the correlation discount
  // resolves (see toBareSourceCatalog / toBareEvidenceSourceIds). No-op on bare
  // inputs (Lookup, calibration corpus) — those are byte-identical.
  const catalog = toBareSourceCatalog(sources);
  const bareEvidence = toBareEvidenceSourceIds(evidence);
  // Apply per-call param overrides (if any) for the duration of this synchronous
  // computation only; assembleVerdict + every scoring helper reads the effective
  // params and the result is pinned into the Verdict. See withScoringParams.
  return withScoringParams(options?.params, () =>
    assembleVerdict(indicator, bareEvidence, catalog, now, options)
  );
}

/**
 * Replay a verdict as of `asOf`: evidence selection + source catalog must both
 * reflect that instant (`sources` should come from sourcesAsOf / SourceHistory).
 * Scoring params still pin via options.params / Verdict.scoringParams.
 */
export function computeVerdictAsOf(
  indicator: Indicator,
  evidence: Evidence[],
  sourcesAsOfCatalog: Record<string, Source>,
  asOf: Date,
  options?: VerdictOptions
): Verdict {
  return computeVerdict(indicator, evidence, sourcesAsOfCatalog, asOf, options);
}

function assembleVerdict(
  indicator: Indicator,
  evidence: Evidence[],
  sources: Record<string, Source>,
  now: Date,
  options?: VerdictOptions
): Verdict {
  const scope = options?.scoringScope ?? "external";
  const normalizedEvidence = evidence.map(refreshVtReputationEvidence);
  const scopedEvidence =
    scope === "external"
      ? filterExternalScoringEvidence(normalizedEvidence, sources)
      : normalizedEvidence;
  // One active pass — scoring collapses it; AbuseIPDB dampener needs the full set.
  const activeEvidence = selectActiveEvidence(indicator.id, scopedEvidence, now);
  const scoringEvidence = collapseActiveEvidenceForScoring(activeEvidence);
  // Corroboration: an independent curated feed (reliability ≥ 0.7 — abuse.ch /
  // ThreatFox, Mandiant, MISP) naming this indicator to a malware family / active
  // C2. It lifts an otherwise weak-band minority VT detection out of "noise"
  // (the weak band discounts UNcorroborated minority VT, which can be FPs).
  const victimInfraSubject = indicator.type === "domain" || indicator.type === "url";
  const curatedMalwareAttribution = scoringEvidence.some(
    (ev) =>
      ev.claimType === "malware_association" &&
      ev.signal === "supporting" &&
      (sources[ev.sourceId]?.reliability ?? 0) >= CURATED_MALWARE_ATTRIBUTION_RELIABILITY &&
      // Victim-infra sign flip: a curated feed naming an apex-domain / URL to a
      // family that only operates on compromised legitimate hosts (Gootloader,
      // Magecart, …) attributes VICTIMHOOD, not maliciousness — it must not lift a
      // weak-band minority detection the way an active-C2 attribution would.
      !(victimInfraSubject && attributesOnlyToVictimInfra(ev.claimValue))
  );
  // Broader attribute corroboration: any structured threat attribution present —
  // named family / adversary / campaign / ATT&CK — including a community OTX pulse
  // that packs it into a neutral reputation row. Corroboration-only: it lifts an
  // existing weak vendor detection, never a bare attribute (see the multipliers).
  const attributeCorroboration =
    curatedMalwareAttribution ||
    hasStructuredThreatAttribution(scoringEvidence, indicator.type);
  // Corroboration gate: do the INDEPENDENT malicious dimensions clear the
  // threshold (2 strong OR 3 moderate)? The strong-single-vendor multiplier only
  // fires in full when corroborated (or attribution corroborates) — a lone strong
  // vendor is a lead, not a verdict (rubric 1.3.0). Weighted by independence
  // dimension, not by vendor/engine/report count (VT's 90 engines = one dimension).
  const corroboration = assessCorroboration(scoringEvidence, sources);
  const factors = scoringEvidence.map((ev) =>
    computeContribution(ev, sources[ev.sourceId], now, scope, indicator.type, {
      curatedMalwareAttribution,
      attributeCorroboration,
      corroborated: corroboration.corroborated,
    })
  );
  let completeness = computeCompleteness(indicator, scoringEvidence, scope);
  const { uncertainty: baseUncertainty, breakdown } = aggregate(factors, sources);

  const params = getScoringParams();
  const base = SCORE_BASE;
  // Corroboration-conditional IP coefficient: the gain applies ONLY to malicious
  // corroboration depth beyond a lone lead, so raising it lifts corroborated composition
  // without touching lone-vendor or benign cases (see ipExternalCoefficientGain). Depth
  // reuses the same independent-dimension assessment as the multiplier gate — no new counter.
  const corroborationDepth = ipCorroborationDepth(
    corroboration.strongDimensions,
    corroboration.moderateDimensions
  );
  const evidenceCoefficient = ipEvidenceCoefficient(
    indicator.type,
    scope,
    hashEvidenceCoefficient(indicator.type, scope, params.evidenceCoefficient),
    corroborationDepth
  );
  const {
    evidenceDelta,
    multiplier: sourceConsensusMultiplier,
    agreement,
  } = applySourceConsensusToEvidenceDelta({
    indicatorId: indicator.id,
    evidence: scoringEvidence,
    sources,
    breakdown,
    coefficient: evidenceCoefficient,
  });
  const internalObservationBonus =
    scope === "external" ? 0 : indicator.internalObservation ? params.internalObservationBonus : 0;
  const cveLinkBonus = Math.max(0, Math.min(80, options?.cveScoreBonus ?? 0));
  // Unanimous-agreement boost: every directional source (no-signal ignored) calls
  // it malicious, and at least two do so. A small confidence bump — never a
  // verdict on its own, and gated to ≥2 so a lone source isn't "agreement".
  const maliciousStances = agreement.stances.filter((s) => s.direction === "malicious").length;
  const contradictingStances = agreement.stances.filter(
    (s) => s.direction === "not_malicious"
  ).length;
  const unanimousMaliciousBonus =
    maliciousStances >= 2 && contradictingStances === 0
      ? params.unanimousMaliciousAgreementBoost
      : 0;
  let raw =
    base +
    evidenceDelta +
    internalObservationBonus +
    cveLinkBonus +
    unanimousMaliciousBonus;
  // Mass-scanner ceiling applies in both scopes; the tenant override (internal
  // telemetry can lift the cap) only makes sense in "full" scope — community
  // scoring never sees tenant signal. See scoring-assembly-adjustments.ts for
  // the ceiling/floor/dampener steps below.
  const tenantThreat =
    scope === "external" ? false : hasTenantThreatSignal(indicator, scoringEvidence, sources);
  const massScannerCeilingResult = applyMassScannerCeiling({ raw, indicator, tenantThreat, params });
  raw = massScannerCeilingResult.raw;
  const massScannerCeiling = massScannerCeilingResult.massScannerCeiling;
  const isMassScannerNoise = Boolean(indicator.isMassScanner && !tenantThreat);

  const knownInfraCeilingResult = applyKnownInfraCeiling({
    raw,
    completeness,
    indicator,
    tenantThreat,
    scoringEvidence,
    sources,
    params,
  });
  raw = knownInfraCeilingResult.raw;
  completeness = knownInfraCeilingResult.completeness;
  const knownInfraCeiling = knownInfraCeilingResult.knownInfraCeiling;

  const benignConsensusResult = applyBenignConsensusAdjustments({
    raw,
    completeness,
    scoringEvidence,
    sources,
    tenantThreat,
    indicatorType: indicator.type,
  });
  raw = benignConsensusResult.raw;
  completeness = benignConsensusResult.completeness;
  const benignConsensusCeiling = benignConsensusResult.benignConsensusCeiling;
  const cleanConsensusCertainty = benignConsensusResult.cleanConsensusCertainty;

  const dropperUrlFloorResult = applyDropperUrlFloor({ raw, indicator });
  raw = dropperUrlFloorResult.raw;
  const dropperUrlFloor = dropperUrlFloorResult.dropperUrlFloor;

  const authoritativeFloorsResult = applyAuthoritativeFloors({
    raw,
    indicator,
    scoringEvidence,
    sources,
    maliciousStances,
    contradictingStances,
    benignConsensusCeiling,
    isMassScannerNoise,
  });
  raw = authoritativeFloorsResult.raw;
  const authoritativeVerdictFloor = authoritativeFloorsResult.authoritativeVerdictFloor;

  // Composable malicious-evidence floor — a hash reaches its band from the number
  // of INDEPENDENT first-party malicious dimensions present (meaningful VT
  // consensus and/or a malicious sandbox detonation), at parity: one dimension →
  // high, two independent → critical. Replaces the old flat VT bonus + separate
  // hash-critical and detonation floors. Gated on benign ceiling / contradiction.
  const maliciousEvidenceFloorResult = applyMaliciousEvidenceFloor({
    raw,
    indicator,
    scoringEvidence,
    scope,
    contradictingStances,
    benignConsensusCeiling,
  });
  raw = maliciousEvidenceFloorResult.raw;
  const maliciousEvidenceFloor = maliciousEvidenceFloorResult.maliciousEvidenceFloor;
  const maliciousFloorCorroborators = maliciousEvidenceFloorResult.maliciousFloorCorroborators;
  const maliciousFloorSourceConfidence =
    maliciousEvidenceFloorResult.maliciousFloorSourceConfidence;

  // IP composable malicious-REPUTATION floor — the IP analogue of the hash floor,
  // but conservative (reputation, not observation): three INDEPENDENT reputation
  // dimensions must agree the IP is actively malicious — AbuseIPDB high-confidence
  // abuse + a strong VT multi-engine detection + GreyNoise MALICIOUS — to floor to
  // HIGH (never critical). GreyNoise-malicious is the explicit scanner gate that
  // separates a documented attacker (fin7) from benign background radiation.
  const ipReputationFloorResult = applyIpMaliciousReputationFloor({
    raw,
    indicator,
    scoringEvidence,
    scope,
    contradictingStances,
    benignConsensusCeiling,
  });
  raw = ipReputationFloorResult.raw;
  const ipReputationFloor = ipReputationFloorResult.ipReputationFloor;
  const ipReputationFloorDimensions = ipReputationFloorResult.ipReputationFloorDimensions;

  // IP corroborated-reputation MEDIUM floor — the softer sibling of the HIGH floor.
  // Lifts to MEDIUM ("investigate", a lead) when the independent-dimension threshold
  // is met (2 strong OR 3 moderate dims, `assessCorroboration` — a dissenting benign
  // scanner does NOT veto here, unlike the HIGH floor) OR a lone MAXIMAL AbuseIPDB
  // (100%) row is present. Lone submaximal (75–99%) stays LOW ("the 62").
  const ipCorroboratedFloorResult = applyIpCorroboratedReputationFloor({
    raw,
    indicator,
    scoringEvidence,
    scope,
    benignConsensusCeiling,
    corroborated: corroboration.corroborated,
  });
  raw = ipCorroboratedFloorResult.raw;
  const ipCorroboratedFloor = ipCorroboratedFloorResult.ipCorroboratedFloor;

  // Read EVERY active AbuseIPDB report row (collapse would keep only one),
  // reusing the active set already computed for scoring.
  const abuseipdbReportClaims = activeEvidence
    .filter((ev) => ev.claimType === "human_analyst_assertion")
    .map((ev) => ev.claimValue);
  const dispositionDampenerResult = applyFailedDispositionDampener({
    raw,
    indicator,
    scope,
    scoringEvidence,
    abuseipdbReportClaims,
    tenantThreat,
    curatedMalwareAttribution,
    authoritativeVerdictFloor,
    maliciousEvidenceFloor,
    ipReputationFloor,
    benignConsensusCeiling,
    isMassScannerNoise,
    params,
  });
  raw = dispositionDampenerResult.raw;
  const dispositionDampener = dispositionDampenerResult.dispositionDampener;

  // Tor-exit ceiling runs last among the downward adjustments: it's a cap on the
  // final assembled score (independent of disposition), keeping shared/dual-use Tor
  // exits out of the maxed critical band reserved for confirmed dedicated infra.
  const torExitCeilingResult = applyTorExitCeiling({
    raw,
    indicator,
    tenantThreat,
    scoringEvidence,
    sources,
    params,
  });
  raw = torExitCeilingResult.raw;
  const torExitCeiling = torExitCeilingResult.torExitCeiling;

  const score = Math.max(SCORE_MIN, Math.min(SCORE_MAX, raw));
  // A dominant clean-AV consensus is a decisive read of the score even on thin
  // coverage, so the band is tight and the low-confidence flag stays off — but
  // this rides on cleanConsensusCertainty, NOT on inflating completeness (which
  // must keep reporting honest coverage). certaintyCompleteness is the local
  // "how sure are we of this score" input; `completeness` remains true coverage.
  const certaintyCompleteness = cleanConsensusCertainty ? 1 : completeness;
  const uncertainty = uncertaintyWithCompleteness(baseUncertainty, certaintyCompleteness, score);
  const low = Math.max(SCORE_MIN, score - uncertainty / 2);
  const high = Math.min(SCORE_MAX, score + uncertainty / 2);

  const flaggedLowConfidence =
    completeness < 0.5 && score < SCORE_FLOOR_HIGH && !cleanConsensusCertainty;

  const assembly: AssemblyBreakdown = {
    base,
    evidenceDelta,
    internalObservationBonus,
    cveLinkBonus,
    unanimousMaliciousBonus,
    sourceConsensusMultiplier,
    massScannerCeiling,
    knownInfraCeiling,
    torExitCeiling,
    benignConsensusCeiling,
    dropperUrlFloor,
    authoritativeVerdictFloor,
    maliciousEvidenceFloor,
    maliciousFloorCorroborators,
    maliciousFloorSourceConfidence,
    ipReputationFloor,
    ipReputationFloorDimensions,
    ipCorroboratedFloor,
    cleanConsensusCertainty,
    dispositionDampener,
    finalScore: score,
  };

  // TIP v2 engine shadow (lib/engine/) is shelved locally and not on the
  // committed tree — do not import it here until that module ships. Live scoring
  // must stay green without it.

  // Temporal shape — the explicit time structure of the evidence (first/last-seen
  // span, malicious-vs-clean sub-spans). Derived over the full ACTIVE set (pre-
  // collapse) so a still-on-record old detection bounds the malicious span even
  // after a fresher clean read wins scoring. Purely descriptive; never changes
  // the score.
  const temporal = computeTemporalShape(activeEvidence, now);

  // Affirmative remediation — a broad detection-grade clean scan that post-dates
  // the last detection is positive evidence a past compromise was cleared, not a
  // passive absence. Hosts only; purely descriptive, never changes the score.
  const remediation = computeRemediationSignal(activeEvidence, temporal, indicator.type, now);

  // Entity legitimacy — the orthogonal "how established is this host" axis, read
  // from domain registration age (whois_record). Purely descriptive; never
  // changes the score. Null when age is unknown or in the ambiguous middle band.
  const legitimacy = computeEntityLegitimacy(activeEvidence, indicator.type, now);

  // Disposition — the orthogonal "what KIND of thing is this" axis. Purely
  // descriptive: read-only over the already-assembled signals, never changes the
  // score. Null when no hypothesis confidently applies.
  const disposition = classifyDisposition({
    indicatorType: indicator.type,
    scoringEvidence,
    sources,
    score,
    curatedMalwareAttribution,
    benignConsensusCeiling,
    cleanConsensusCertainty,
    ipReputationFloor,
    ipCorroboratedFloor,
    maliciousEvidenceFloor,
    authoritativeVerdictFloor,
    dropperUrlFloor,
    maliciousStances,
    contradictingStances,
    temporal,
    remediation,
  });

  return {
    indicatorId: indicator.id,
    score,
    uncertaintyLow: low,
    uncertaintyHigh: high,
    completeness,
    decomposition: factors,
    aggregation: breakdown,
    assembly,
    computedAt: now.toISOString(),
    modelVersion: "v0.3.1",
    flaggedLowConfidence,
    scoringParams: snapshotScoringParams(),
    disposition,
    temporal,
    remediation,
    legitimacy,
  };
}

// Completeness = fraction of expected evidence types present (§4.3).
export function computeCompleteness(
  indicator: Indicator,
  evidence: Evidence[],
  scope: ScoringScope = "full"
): number {
  // A private/reserved IP (RFC 1918, loopback, link-local, CGNAT) is not
  // externally observable — vendors structurally can't report on it. In external
  // scope the expected evidence set is therefore effectively empty: having no
  // external signal is COMPLETE knowledge, not a coverage gap. Return full
  // completeness so confidence in the (correctly low) score reads HIGH, not low.
  if (
    scope === "external" &&
    indicator.type === "ip" &&
    isExternallyUnobservableForScoring(indicator.value)
  ) {
    return 1;
  }
  const expected =
    scope === "external" ? EXTERNAL_EXPECTED_EVIDENCE[indicator.type] : EXPECTED_EVIDENCE[indicator.type];
  if (!expected || expected.length === 0) return 1;
  const present = new Set(evidence.map((e) => e.claimType));
  const matches = expected.filter((c) => present.has(c)).length;
  return matches / expected.length;
}

export function bucketFromScore(score: number): Bucket {
  if (score >= SCORE_FLOOR_CRITICAL) return "critical";
  if (score >= SCORE_FLOOR_HIGH) return "high";
  if (score >= SCORE_FLOOR_MEDIUM) return "medium";
  return "low";
}

export function bucketLabel(b: Bucket): string {
  return {
    critical: "Critical",
    high: "High",
    medium: "Medium",
    low: "Low",
    benign: "Likely benign",
    unknown: "Insufficient",
  }[b];
}

/**
 * Per-bucket MODEL reliability — of the verdicts the model scores into each
 * bucket, the fraction confirmed against the calibration corpus (§4.4). Source:
 * confusion matrix from `evaluateCalibrationCorpus` (predicted-bucket precision;
 * "benign" folded into "low"). Confidence is multiplied by this so it can never
 * exceed how accurate the model actually is at that bucket — the model over-calls
 * "low" (≈0.72), so a low verdict is discounted more than a high/critical one.
 * Tunable; refresh from the corpus as the model improves.
 */
export const MODEL_BUCKET_CALIBRATION: Record<Bucket, number> = {
  // Refreshed after the 2026-07-16 retune (corpus per-predicted-bucket precision).
  low: 0.9,
  medium: 0.95,
  high: 0.95,
  critical: 0.95,
  // Never surfaced as score buckets (see project_verdict_buckets); no discount.
  benign: 1,
  unknown: 1,
};

/** 0..1 — how well the score reflects the evidence, capped by model reliability. */
export function computeScoreConfidence(verdict: Verdict): number {
  if (verdict.decomposition.length === 0) return 0;

  const {
    score,
    completeness,
    uncertaintyLow,
    uncertaintyHigh,
    aggregation,
    assembly,
    flaggedLowConfidence,
  } = verdict;

  // Coverage feeds confidence, but a dominant clean-AV consensus is a decisive
  // read even when coverage is thin — its certainty rides on cleanConsensusCertainty
  // rather than on completeness (which stays honest at true coverage). This is the
  // "confidence, not completeness" split: the analyst sees low completeness AND high
  // confidence — "the evidence we have is clear, we don't have much of it."
  const coverage = assembly.cleanConsensusCertainty ? 1 : completeness;
  const bandWidth = (uncertaintyHigh - uncertaintyLow) / SCORE_MAX;
  const tightness = 1 - Math.min(1, bandWidth * 1.25);
  const grounding = Math.min(1, aggregation.effectiveN / 2);

  const scoreAboveBase = score - SCORE_BASE;
  const evidenceDelta = assembly.evidenceDelta;
  let alignment = 1;
  if (Math.abs(scoreAboveBase) > 50 && Math.abs(evidenceDelta) > 5) {
    alignment = (scoreAboveBase > 0) === (evidenceDelta > 0) ? 1 : 0.55;
  }

  let confidence =
    coverage * 0.4 + tightness * 0.35 + grounding * 0.15 + alignment * 0.1;

  if (flaggedLowConfidence) {
    confidence *= 0.75;
  }

  // Confidence coupling for the composable malicious-evidence floor: when a hash's
  // band was SET by the floor (maliciousEvidenceFloor non-null), the certainty of
  // that band is bounded by how many INDEPENDENT dimensions corroborated it. A
  // single-dimension floor (one VT consensus OR one detonation) is a real but
  // single-source assertion — it must not read as near-certain; two independent
  // dimensions agreeing lift the cap. This keeps parity with the score itself:
  // reaching critical needs corroboration, and so does high confidence in it.
  if (assembly.maliciousEvidenceFloor != null) {
    const corroborators = assembly.maliciousFloorCorroborators ?? 0;
    const srcConf = assembly.maliciousFloorSourceConfidence;
    if (corroborators >= 2) {
      // Two independent dimensions agree — the corroborated ceiling.
      confidence = Math.min(confidence, 0.75);
    } else if (srcConf != null) {
      // Lone STRONG AV consensus. Its certainty is governed by HOW strong the
      // consensus is, not by completeness — the same "the evidence we have is
      // clear, we just don't have much of it" split as cleanConsensusCertainty,
      // but for a malicious majority. So confidence TRACKS the VT source confidence
      // (which climbs ~0.5 → 0.95 with the deciding-engine count and was otherwise
      // discarded) instead of pinning flat at the thin-coverage base. Mapped to
      // [0.55, 0.72] and PINNED: a heavy consensus reads sharper, a barely-strong
      // one softer, and every lone dimension stays BELOW the two-dimension 0.75 so
      // corroboration still buys the higher ceiling (parity).
      //
      // NOTE — within the strong band this reads near-flat BY DESIGN, not as an
      // unfinished ramp. VT's source confidence saturates there (an 11/70 and a
      // 70/70 consensus are both "overwhelming" to that single source), so the
      // SCORE ramps with consensus strength while CONFIDENCE — certainty about one
      // source — does not. Score varies because the evidence does; confidence holds
      // because the source's certainty about it holds. That flatness is honest.
      const t = Math.max(0, Math.min(1, (srcConf - 0.5) / (0.95 - 0.5)));
      confidence = 0.55 + (0.72 - 0.55) * t;
    } else {
      // Single dimension with no threaded source confidence (a lone detonation, or a
      // marginal consensus floored to MEDIUM) — the flat single-source cap.
      confidence = Math.min(confidence, 0.55);
    }
  }

  // Cap by how accurate the model actually is at this bucket — you can't be more
  // confident in the verdict than the model's demonstrated reliability there.
  // Benign-consensus is exempt: it's a distinct high-reliability determination
  // (detection-grade sources clean), not the generic over-called-"low" failure
  // mode the per-bucket factor corrects for. A dominant clean AV majority
  // (cleanConsensusCertainty) is exempt for the same reason — 89-of-91 vendors
  // agreeing is a high-certainty read, not the over-called-"low" failure mode.
  // A known-infrastructure ceiling (Role 2) is exempt too: the identity of the
  // infra IS the decisive fact, so the low score is a confident relevance call,
  // not a thin-data guess.
  const modelReliability =
    verdict.assembly.benignConsensusCeiling != null ||
    verdict.assembly.cleanConsensusCertainty ||
    verdict.assembly.knownInfraCeiling != null
      ? 1
      : (MODEL_BUCKET_CALIBRATION[bucketFromScore(score)] ?? 1);
  confidence *= modelReliability;

  return Math.max(0, Math.min(1, confidence));
}

export function scoreConfidencePct(verdict: Verdict): number {
  return Math.round(computeScoreConfidence(verdict) * 100);
}

// Adapter — spread into a design-system ScoreChip. Keeps the primitive ignorant
// of the Verdict domain object (per components/design-system/ rule).
export function verdictChipProps(v: Verdict) {
  return {
    score: v.score,
    uncertaintyLow: v.uncertaintyLow,
    uncertaintyHigh: v.uncertaintyHigh,
    completeness: v.completeness,
    confidence: computeScoreConfidence(v),
    severity: bucketFromScore(v.score),
  };
}
