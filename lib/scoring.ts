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
  hashVendorConsensusBonus,
  hasHashCriticalConsensus,
  HASH_EXTERNAL_EXPECTED_EVIDENCE,
} from "./scoring-hash";
import {
  ipEvidenceCoefficient,
  ipReputationWeightMultiplier,
  abuseipdbFailedBlockedBruteforce,
} from "./scoring-ip";
import { domainReputationWeightMultiplier } from "./scoring-domain";
import {
  classifyAbuseIPDBActivityFromReportClaims,
  isFailedLowImpactActivity,
} from "./connectors/abuseipdb-activity";
import { applySourceConsensusToEvidenceDelta } from "./scoring-consensus";
import { hasTenantThreatSignal, vendorEvidenceWeight, filterExternalScoringEvidence } from "./scoring-signals";
import { assessBenignConsensus, BENIGN_CONSENSUS_CEILING } from "./scoring-benign-consensus";
import { isMalwareDropperUrl, MALWARE_DROPPER_URL_FLOOR } from "./scoring-url-heuristics";
import { isExternallyUnobservableForScoring } from "./ip-classification";
import { knownInfrastructure, specialUseName } from "./special-use-classification";
import { refreshVtReputationEvidence } from "./vt-reputation";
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

// Score scale — verdict scores run 0..1000 in four buckets (low → critical).
// Indicators start at 0; supporting evidence builds the score upward. Absence of
// evidence is "no demonstrated threat," not neutral suspicion.
export const SCORE_MIN = 0;
export const SCORE_MAX = 1000;
export const SCORE_BASE = 0;
/** Maps aggregated evidence contribution onto the 0..1000 scale. */
export const SCORE_EVIDENCE_COEFFICIENT = DEFAULT_SCORING_PARAMS.evidenceCoefficient;
/** Tenant internal observation elevates into High when no other telemetry is present. */
export const SCORE_INTERNAL_OBSERVATION_BONUS = DEFAULT_SCORING_PARAMS.internalObservationBonus;
export const SCORE_MASS_SCANNER_CEILING = DEFAULT_SCORING_PARAMS.massScannerCeiling;

/** Widens the uncertainty band when expected evidence types are missing. */
export const COMPLETENESS_UNCERTAINTY_SCALE = 220;

export const SCORE_FLOOR_MEDIUM = 200;
export const SCORE_FLOOR_HIGH = 500;
export const SCORE_FLOOR_CRITICAL = 800;

/** A supporting `malware_association` from a source at least this reliable is a
 *  curated threat-feed attribution (abuse.ch/ThreatFox 0.72, Mandiant, MISP, RF),
 *  not a crowd pulse — credible enough to corroborate a weak-band minority VT
 *  detection. Mirrors CURATED_FEED_RELIABILITY in scoring-benign-consensus.ts. */
const CURATED_MALWARE_ATTRIBUTION_RELIABILITY = 0.7;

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
 */
export function hasStructuredThreatAttribution(evidence: Evidence[]): boolean {
  return evidence.some((ev) => {
    if (ev.signal === "contradicting") return false;
    if (STRUCTURED_ATTRIBUTION_CLAIMS.has(ev.claimType)) return true;
    // Marker-based (OTX) attribution rides on neutral rows. An explicit community
    // false-positive flag on the same pulse is real pushback — never let its threat
    // markers corroborate a weak vendor detection.
    if (OTX_FALSE_POSITIVE_MARKER_RE.test(ev.claimValue)) return false;
    return OTX_ATTRIBUTION_MARKER_RE.test(ev.claimValue);
  });
}

/** Confidence a curated malware/C2 attribution must carry to floor the verdict
 *  (not merely corroborate). Deliberately high — a single imperfect feed
 *  (reliability ~0.72) is wrong often enough that only a near-certain attribution
 *  should force a band. ThreatFox "confidence 100%" → 1.0; a 75% guess stays
 *  corroboration only. */
const AUTHORITATIVE_ATTRIBUTION_CONFIDENCE = 0.9;
/** Source ids whose supporting claim is a hard, single-source malicious verdict
 *  (not crowd reputation) — the list browsers block on / a curated phishing feed. */
const HARD_VERDICT_SOURCE_IDS = new Set(["src_google_safe_browsing", "src_openphish"]);

/** Reserved / documentation / test hostnames (RFC 2606 & 6761) are non-routable
 *  and can't be real infrastructure, so an authoritative-verdict floor must never
 *  apply to them (e.g. Google's malware.testing.google.test probe URL). */
function isReservedOrTestHost(indicator: Indicator): boolean {
  if (indicator.type !== "domain" && indicator.type !== "url") return false;
  let host = indicator.value.toLowerCase();
  if (indicator.type === "url") {
    try {
      host = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(host) ? host : `http://${host}`).hostname;
    } catch {
      return false;
    }
  }
  // Single source of truth for reserved/test/infra-only names (RFC 2606/6761,
  // incl. .local / .arpa) — the Role 1 classifier predicate.
  return specialUseName(host);
}

/** The highest band an authoritative single-source verdict should floor the score
 *  to, or null if no such verdict is present. Curated malware/C2 attribution and
 *  Google Safe Browsing → high; a phishing verdict (OpenPhish / GSB social
 *  engineering) → medium. */
function authoritativeVerdictFloorLevel(
  evidence: Evidence[],
  sources: Record<string, Source>
): number | null {
  let floor = 0;
  for (const ev of evidence) {
    if (ev.signal !== "supporting") continue;
    const summary = ev.claimValue.toLowerCase();

    // Curated, high-confidence malware / active-C2 attribution (ThreatFox, MISP…).
    if (
      ev.claimType === "malware_association" &&
      (sources[ev.sourceId]?.reliability ?? 0) >= CURATED_MALWARE_ATTRIBUTION_RELIABILITY &&
      ev.sourceConfidence >= AUTHORITATIVE_ATTRIBUTION_CONFIDENCE
    ) {
      floor = Math.max(floor, SCORE_FLOOR_HIGH);
      continue;
    }

    if (HARD_VERDICT_SOURCE_IDS.has(ev.sourceId)) {
      // GSB malware / unwanted software → high; phishing (either source) → medium.
      const phishingOnly =
        /phish|social engineering/.test(summary) && !/malware|unwanted/.test(summary);
      floor = Math.max(floor, phishingOnly ? SCORE_FLOOR_MEDIUM : SCORE_FLOOR_HIGH);
    }
  }
  return floor > 0 ? floor : null;
}

// Inherent claim weight — different evidence types carry different weight.
const CLAIM_WEIGHTS: Record<ClaimType, number> = {
  human_analyst_assertion: 18,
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
  greynoise_classification: 12, // external context; tenant telemetry can outweigh
  passive_dns: 4,
  resolution: 3,
  whois_record: 3,
  tls_observation: 5,
  vulnerability_metadata: 10,
  known_exploited: 24,
  exploit_probability: 14,
};

// Claim-type-specific recency decay half-lives in days.
const RECENCY_HALF_LIFE: Record<ClaimType, number> = {
  network_telemetry: 14,
  sandbox_detonation: 60,
  yara_match: 365,
  sigma_match: 90,
  human_analyst_assertion: 180,
  ttp_observation: 365,
  campaign_association: 365,
  malware_association: 365,
  infrastructure_overlap: 90,
  victimology: 365,
  reputation_assertion: 21,
  greynoise_classification: 30,
  passive_dns: 30,
  resolution: 30,
  whois_record: 180,
  tls_observation: 30,
  vulnerability_metadata: 180,
  known_exploited: 90,
  exploit_probability: 14,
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
  const days = (now.getTime() - observed) / (1000 * 60 * 60 * 24);
  const halfLife = RECENCY_HALF_LIFE[claimType] ?? 90;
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
}

// Layer 1: signed contribution for one evidence record.
export function computeContribution(
  ev: Evidence,
  source: Source,
  now: Date = new Date(),
  scope: ScoringScope = "full",
  indicatorType?: IndicatorType,
  context?: ContributionContext
): VerdictFactor {
  const baseWeight = CLAIM_WEIGHTS[ev.claimType] ?? 5;
  const recency = recencyMultiplier(ev.observedAt, ev.claimType, now);
  const reliability = source.reliability;
  const direction = ev.signal === "supporting" ? 1 : ev.signal === "contradicting" ? -1 : 0;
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
          curatedMalwareAttribution: context?.curatedMalwareAttribution ?? false,
          attributeCorroboration: context?.attributeCorroboration ?? false,
        })
      : 1;
  const domainWeightMultiplier =
    indicatorType != null
      ? domainReputationWeightMultiplier(indicatorType, ev, scope, {
          attributeCorroboration: context?.attributeCorroboration ?? false,
        })
      : 1;

  const contribution =
    direction *
    baseWeight *
    reliability *
    recency *
    transitivePenalty *
    sourceConfidence *
    vendorEvidenceWeight(ev, source, { externalOnly }) *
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
    explanation: describeEvidenceContribution(ev, source, contribution),
  };
}

/**
 * Evidence eligible for scoring — matches source-agreement semantics:
 * drop superseded/expired claims, then keep each source's latest assertion
 * per claim type. Keying by (source, claimType) — not source alone — is
 * deliberate: multi-claim vendors like VirusTotal emit several claim types in
 * one pull (reputation_assertion + network_telemetry + passive_dns), and
 * collapsing to a single row per source would silently drop the decisive
 * reputation signal whenever a neutral record happened to be asserted later.
 */
export function selectScoringEvidence(
  indicatorId: string,
  evidence: Evidence[],
  now: Date = new Date()
): Evidence[] {
  const active = selectActiveEvidence(indicatorId, evidence, now);

  const latestBySourceClaim = new Map<string, Evidence>();
  for (const ev of active) {
    const key = `${ev.sourceId}::${ev.claimType}`;
    const prev = latestBySourceClaim.get(key);
    if (!prev || new Date(ev.assertedAt).getTime() > new Date(prev.assertedAt).getTime()) {
      latestBySourceClaim.set(key, ev);
    }
  }

  return [...latestBySourceClaim.values()];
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

  const dimensions: AggregationDimension[] = [];
  let weightedTotal = 0;
  let effectiveN = 0;
  for (const [dim, group] of Object.entries(byDimension)) {
    const sorted = [...group].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
    let discountedTotal = 0;
    let dimEffectiveN = 0;
    sorted.forEach((f, idx) => {
      const discount = idx === 0 ? 1 : Math.pow(0.5, idx); // 1.0, 0.5, 0.25, ...
      discountedTotal += f.contribution * discount;
      dimEffectiveN += discount;
    });
    dimensions.push({
      dimension: dim,
      factors: group.length,
      topContribution: sorted[0].contribution,
      discountedTotal,
      effectiveN: dimEffectiveN,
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
   * Which evidence the score is computed from. Defaults to "external": the
   * community/vendor score shown identically in the IDE and on the enterprise
   * indicator page. Tenant telemetry, analyst assertions, and the internal-
   * observation bonus are shown as separate context but never fold into the
   * number, so the same enrichment data always yields the same score. Pass
   * "full" to opt into tenant-weighted scoring (internal evidence + bonuses).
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

export function computeVerdict(
  indicator: Indicator,
  evidence: Evidence[],
  sources: Record<string, Source>,
  now: Date = new Date(),
  options?: VerdictOptions
): Verdict {
  // Apply per-call param overrides (if any) for the duration of this synchronous
  // computation only; assembleVerdict + every scoring helper reads the effective
  // params and the result is pinned into the Verdict. See withScoringParams.
  return withScoringParams(options?.params, () =>
    assembleVerdict(indicator, evidence, sources, now, options)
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
  const scoringEvidence = selectScoringEvidence(indicator.id, scopedEvidence, now);
  // Corroboration: an independent curated feed (reliability ≥ 0.7 — abuse.ch /
  // ThreatFox, Mandiant, MISP) naming this indicator to a malware family / active
  // C2. It lifts an otherwise weak-band minority VT detection out of "noise"
  // (the weak band discounts UNcorroborated minority VT, which can be FPs).
  const curatedMalwareAttribution = scoringEvidence.some(
    (ev) =>
      ev.claimType === "malware_association" &&
      ev.signal === "supporting" &&
      (sources[ev.sourceId]?.reliability ?? 0) >= CURATED_MALWARE_ATTRIBUTION_RELIABILITY
  );
  // Broader attribute corroboration: any structured threat attribution present —
  // named family / adversary / campaign / ATT&CK — including a community OTX pulse
  // that packs it into a neutral reputation row. Corroboration-only: it lifts an
  // existing weak vendor detection, never a bare attribute (see the multipliers).
  const attributeCorroboration =
    curatedMalwareAttribution || hasStructuredThreatAttribution(scoringEvidence);
  const factors = scoringEvidence.map((ev) =>
    computeContribution(ev, sources[ev.sourceId], now, scope, indicator.type, {
      curatedMalwareAttribution,
      attributeCorroboration,
    })
  );
  let completeness = computeCompleteness(indicator, scoringEvidence, scope);
  const { uncertainty: baseUncertainty, breakdown } = aggregate(factors, sources);

  const params = getScoringParams();
  const base = SCORE_BASE;
  const evidenceCoefficient = ipEvidenceCoefficient(
    indicator.type,
    scope,
    hashEvidenceCoefficient(indicator.type, scope, params.evidenceCoefficient)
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
  const hashConsensusBonus =
    hashVendorConsensusBonus(indicator.type, scoringEvidence, scope) * sourceConsensusMultiplier;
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
    hashConsensusBonus +
    internalObservationBonus +
    cveLinkBonus +
    unanimousMaliciousBonus;
  // Mass-scanner ceiling is a community-relevance signal, so it applies in both
  // scopes. The tenant override (internal telemetry can lift the cap) only makes
  // sense in "full" scope — community scoring never sees tenant signal.
  const tenantThreat =
    scope === "external" ? false : hasTenantThreatSignal(indicator, scoringEvidence, sources);
  let massScannerCeiling: number | null = null;
  if (indicator.isMassScanner && !tenantThreat && raw > params.massScannerCeiling) {
    massScannerCeiling = raw;
    raw = params.massScannerCeiling;
  }

  // Role 2 — known-infrastructure ceiling. Public resolvers (1.1.1.1, dns.google),
  // DNS root / NTP time hosts, and OS captive-portal check hosts are shared critical
  // infra: external "malicious" pulls on them are almost always reputation noise /
  // community chatter that swept the shared address in, not a real verdict on the
  // infra. Mirror the mass-scanner ceiling: cap the score into the low band and treat
  // completeness as full (the identity of the infra IS the decisive fact, so confidence
  // reads high — a resolver shouldn't show a scary score with a shrug). NOT a benign
  // verdict: a HARD curated malware/C2 attribution (sourceConfidence ≥ 0.9) or an
  // authoritative verdict (GSB/OpenPhish) lifts the cap via
  // authoritativeVerdictFloorLevel — soft curated malware_association (reliability
  // ≥ 0.7, any confidence) must NOT lift, or a weak ThreatFox FP on 1.1.1.1 would
  // bypass the ceiling. Tenant telemetry overrides it — same as the mass-scanner
  // ceiling. Only SOFT external chatter is capped.
  const isKnownInfrastructure = knownInfrastructure(indicator.type, indicator.value) !== null;
  let knownInfraCeiling: number | null = null;
  if (
    isKnownInfrastructure &&
    !tenantThreat &&
    authoritativeVerdictFloorLevel(scoringEvidence, sources) === null &&
    raw > params.knownInfraCeiling
  ) {
    knownInfraCeiling = raw;
    raw = params.knownInfraCeiling;
    completeness = 1;
  }

  // Benign-consensus ceiling — when detection-grade sources say clean and the
  // only malicious pull is soft attribution/community noise, the score collapses
  // to a benign floor. Determined from evidence (not an allowlist); tenant
  // telemetry overrides it via `tenantThreat`, same as the mass-scanner ceiling.
  let benignConsensusCeiling: number | null = null;
  let cleanConsensusCertainty = false;
  const benignConsensus = assessBenignConsensus(scoringEvidence, sources, {
    tenantThreat,
    indicatorType: indicator.type,
  });
  if (benignConsensus.noiseDominated) {
    // A clean detection-grade consensus is a CONFIDENT benign verdict, not thin
    // data — the decisive evidence is present. Treat completeness as full so
    // confidence reads high (like a private/reserved IP), even though the soft
    // noise is sparse. Score still collapses to the benign floor.
    completeness = 1;
    if (raw > BENIGN_CONSENSUS_CEILING) {
      benignConsensusCeiling = raw;
      raw = BENIGN_CONSENSUS_CEILING;
    }
  } else if (benignConsensus.dominantCleanConsensus) {
    // Overwhelming clean AV majority (e.g. 89-of-91 vendors "not bad") with only a
    // sub-threshold minority flag. Those 89 vendors are decisive about the true
    // state, so confidence should read high — but a real minority still flags it,
    // so we do NOT floor the score. Confidence only: full completeness + exempt the
    // per-bucket model cap (see computeScoreConfidence). Score is left untouched.
    cleanConsensusCertainty = true;
    completeness = 1;
  }

  // Structural malware-dropper URL floor — a raw-IP host serving an arch-named
  // binary / dropper script is unambiguous malware distribution, so it lands in
  // "high" even before vendor corroboration (catches VT-lagging fresh droppers).
  let dropperUrlFloor: number | null = null;
  if (
    indicator.type === "url" &&
    isMalwareDropperUrl(indicator.value) &&
    raw < MALWARE_DROPPER_URL_FLOOR
  ) {
    dropperUrlFloor = raw;
    raw = MALWARE_DROPPER_URL_FLOOR;
  }

  // Authoritative-verdict floor — a hard malicious determination (near-certain
  // curated malware/C2 attribution, Google Safe Browsing, OpenPhish) that is
  // CORROBORATED (≥2 independent malicious stances) shouldn't sit below its band
  // just because the consensus math stopped short of the floor. Corroboration is
  // required because a lone imperfect feed produces false positives (see the
  // synthetic-outcomes calibration corpus). Gated further so benign wins where it
  // should: skip when a benign ceiling already applied (benign-consensus OR a
  // confirmed mass scanner), on a reserved/test host, and on any contradiction.
  let authoritativeVerdictFloor: number | null = null;
  if (
    maliciousStances >= 2 &&
    benignConsensusCeiling === null &&
    massScannerCeiling === null &&
    contradictingStances === 0 &&
    !isReservedOrTestHost(indicator) &&
    // Role 1: a non-routable / reserved IP can't be real external infra, so an
    // authoritative external verdict on it is misattribution — never floor it.
    !(indicator.type === "ip" && isExternallyUnobservableForScoring(indicator.value))
  ) {
    const floorLevel = authoritativeVerdictFloorLevel(scoringEvidence, sources);
    if (floorLevel !== null && raw < floorLevel) {
      authoritativeVerdictFloor = raw;
      raw = floorLevel;
    }
  }

  // Hash critical floor — a file hash with a MEANINGFUL malicious AV consensus
  // (≥3 flagging engines AND ≥8% of the panel — see meaningfulHashDetection) is the
  // malicious artifact itself, not shared infra: there's no benign explanation the
  // way a busy IP/domain has. So it should land in "critical", never merely "high",
  // regardless of how the consensus math lands. The bar is "meaningful" (a benign
  // file rarely clears both), not a full-panel majority. Gated like the
  // authoritative floor: skip when a benign ceiling applied or any source
  // contradicts (e.g. an NSRL known-good row), so benign still wins.
  let hashCriticalFloor: number | null = null;
  if (
    benignConsensusCeiling === null &&
    contradictingStances === 0 &&
    raw < SCORE_FLOOR_CRITICAL &&
    hasHashCriticalConsensus(indicator.type, scoringEvidence, scope)
  ) {
    hashCriticalFloor = raw;
    raw = SCORE_FLOOR_CRITICAL;
  }

  // Failed-disposition dampener — the AbuseIPDB report comments identify the
  // reported activity as brute-force / scanning that is being blocked/failing
  // (no success markers), and no worse activity class is present (a failed
  // exploit / C2 / web-app attempt is excluded by abuseipdbFailedBlockedBruteforce).
  // Such an IP is still malicious infra, but blocked low-impact activity should
  // not read as critical, so we SCALE the severity down (never a hard cap).
  // Gated hard: skip when any malicious floor fired (authoritative/hash-critical),
  // when a CURATED malware/C2 attribution names this IP as real malware infra, when
  // a benign/mass-scanner ceiling already applied, or under internal tenant threat.
  // Gate on curatedMalwareAttribution (not the broader attributeCorroboration):
  // an OTX honeypot brute-force pulse names the SAME low-impact activity (ATT&CK
  // T1110/T1595, "#LowFi:BRUTE") and must not veto the dampener — only a trusted-
  // feed malware_association should. abuseipdbFailedBlockedBruteforce already
  // excludes any high-impact activity label in the AbuseIPDB claim itself.
  //
  // The primary trigger reads the disposition phrase the connector stamps into the
  // AbuseIPDB reputation claim. Legacy enrichments whose reputation claim predates
  // phrase-stamping still show "failed brute-force" in the UI panel (which re-derives
  // from report rows) while the stamped-phrase path never fires — a scorer/display
  // drift. The fallback re-derives the same profile from the persisted "AbuseIPDB
  // report:" claims (human_analyst_assertion evidence) exactly as the panel does, so
  // both agree. Only fires when no floor/ceiling/curated attribution intervenes (same
  // hard gate as the stamped-phrase path).
  const stampedFailedDisposition = scoringEvidence.some(
    (ev) =>
      ev.signal === "supporting" &&
      ev.claimType === "reputation_assertion" &&
      abuseipdbFailedBlockedBruteforce(ev.claimValue)
  );
  const derivedFailedDisposition =
    !stampedFailedDisposition &&
    (() => {
      // Read EVERY active AbuseIPDB report row (selectScoringEvidence would collapse
      // the repeating human_analyst_assertion rows to one), but from the active set
      // so superseded / retracted / expired report claims can't dampen.
      const reportClaims = selectActiveEvidence(indicator.id, scopedEvidence, now)
        .filter((ev) => ev.claimType === "human_analyst_assertion")
        .map((ev) => ev.claimValue);
      const profile = classifyAbuseIPDBActivityFromReportClaims(reportClaims);
      return profile !== null && isFailedLowImpactActivity(profile);
    })();
  let dispositionDampener: number | null = null;
  if (
    indicator.type === "ip" &&
    scope === "external" &&
    !tenantThreat &&
    !curatedMalwareAttribution &&
    authoritativeVerdictFloor === null &&
    hashCriticalFloor === null &&
    benignConsensusCeiling === null &&
    massScannerCeiling === null &&
    (stampedFailedDisposition || derivedFailedDisposition)
  ) {
    const damped = Math.max(
      params.dispositionFailedFloor,
      raw * params.dispositionFailedMultiplier
    );
    if (damped < raw) {
      dispositionDampener = raw;
      raw = damped;
    }
  }

  const score = Math.max(SCORE_MIN, Math.min(SCORE_MAX, raw));
  const uncertainty = uncertaintyWithCompleteness(baseUncertainty, completeness, score);
  const low = Math.max(SCORE_MIN, score - uncertainty / 2);
  const high = Math.min(SCORE_MAX, score + uncertainty / 2);

  const flaggedLowConfidence =
    completeness < 0.5 && score < SCORE_FLOOR_HIGH;

  const assembly: AssemblyBreakdown = {
    base,
    evidenceDelta,
    internalObservationBonus,
    cveLinkBonus,
    hashVendorConsensusBonus: hashConsensusBonus,
    unanimousMaliciousBonus,
    sourceConsensusMultiplier,
    massScannerCeiling,
    knownInfraCeiling,
    benignConsensusCeiling,
    dropperUrlFloor,
    authoritativeVerdictFloor,
    hashCriticalFloor,
    cleanConsensusCertainty,
    dispositionDampener,
    finalScore: score,
  };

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

  const coverage = completeness;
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
