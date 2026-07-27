/**
 * Generate the oracle-anchored calibration snapshot from real IOCs.
 *
 * For each ground-truth IOC (malicious from abuse.ch Feodo/MalwareBazaar/URLhaus,
 * benign from top-lists), pull real vendor enrichment, keep the scoreable
 * evidence, and label it by the held-out oracle. The held-out feed that provides
 * the LABEL is stripped from the scoring evidence (`stripOracleEvidence`) so the
 * model isn't graded on its own answer key — this track measures whether the
 * score tracks reality from INDEPENDENT signals.
 *
 * Deps are injected so this is unit-testable with fakes; the script wires the
 * real feeds + `enrichIndicator`.
 */

import { canonicalizeIndicator } from "../indicator-normalize";
import { mergeEnrichmentForScoring } from "../indicator-verdict";
import { stripOracleEvidence, stripOracleSources } from "../outcome-ledger/ledger";
import { seedSources } from "../seed";
import type { EnrichmentResult } from "../enrichment/types";
import type { IndicatorType, Source } from "../types";
import {
  classifyLaunderRisk,
  type OracleAnchoredSnapshot,
  type OracleAnchoredSnapshotCase,
  type OracleDisposition,
  type OracleLabelFeed,
} from "./oracle-anchored-corpus";

const SOURCES_BY_ID: Record<string, Source> = Object.fromEntries(
  seedSources.map((s) => [s.id, s])
);

export interface OracleIocCandidate {
  type: IndicatorType;
  value: string;
  disposition: OracleDisposition;
  revealingSources: string[];
  /** Which held-out product supplied the label — drives the laundering audit. */
  labelFeed: OracleLabelFeed;
}

export interface BuildOracleSnapshotDeps {
  /** Ground-truth IOCs from the held-out oracle feeds. */
  loadCandidates: () => Promise<OracleIocCandidate[]>;
  /** Real vendor enrichment for one IOC (the same path lookups use). */
  enrich: (type: IndicatorType, value: string) => Promise<EnrichmentResult>;
  now?: () => Date;
  /** Cap the snapshot size (feeds can be large); newest/first N. */
  maxCases?: number;
}

/** Build one anchored case: enrich → strip oracle evidence → label. Returns null
 *  when nothing scoreable survives the leakage strip (can't measure it fairly). */
export async function buildOracleAnchoredCase(
  candidate: OracleIocCandidate,
  enrich: BuildOracleSnapshotDeps["enrich"],
  capturedAt: string
): Promise<OracleAnchoredSnapshotCase | null> {
  const enrichment = await enrich(candidate.type, candidate.value);
  const indicator = canonicalizeIndicator({
    id: `oracle_${candidate.type}_${candidate.value}`,
    type: candidate.type,
    value: candidate.value,
    state: "provisional",
    createdAt: capturedAt,
    submittedBy: "oracle-anchored-snapshot",
    sensitivity: "TLP:CLEAR",
    activityClass: "unknown",
    tags: [],
    threatGroupIds: [],
    campaignIds: [],
    internalObservation: false,
    isMassScanner: false,
    mitreTechniques: [],
  });

  const merged = mergeEnrichmentForScoring(indicator, [], enrichment);
  // Leakage guard: the held-out oracle feed that labels this IOC must not also
  // score it. Strips src_abuse_ch / KEV / top-lists / RIOT from the evidence.
  const evidence = stripOracleEvidence(merged.evidence);
  if (evidence.length === 0) return null;

  const referenced = new Set(evidence.map((e) => e.sourceId));
  const sources = stripOracleSources(
    Object.fromEntries(
      Object.entries(SOURCES_BY_ID).filter(([id]) => referenced.has(id))
    )
  );

  const baseCase: OracleAnchoredSnapshotCase = {
    id: `oracle_${candidate.type}_${candidate.value}`,
    indicator: merged.indicator,
    evidence,
    sources,
    oracleDisposition: candidate.disposition,
    revealingSources: candidate.revealingSources,
    labelFeed: candidate.labelFeed,
    capturedAt,
  };

  // Laundering audit (two-bound): surviving scoring sources that could carry the
  // oracle label back in. `confirmed` = a vendor PROVEN to ingest the feed (VT ⊃
  // abuse.ch); `suspected` = a threat-aggregation source that COULD echo it but
  // isn't proven to. Both are STAMPED for provenance, but the metric derives from
  // each case's surviving sources at eval time, so old snapshots still classify.
  const { confirmed, suspected } = classifyLaunderRisk(baseCase);

  return {
    ...baseCase,
    laundryRiskSources: confirmed,
    suspectedLaundrySources: suspected,
  };
}

export async function buildOracleAnchoredSnapshot(
  deps: BuildOracleSnapshotDeps
): Promise<OracleAnchoredSnapshot> {
  const now = deps.now ?? (() => new Date());
  const capturedAt = now().toISOString();
  const candidates = await deps.loadCandidates();
  const limited =
    deps.maxCases != null ? candidates.slice(0, deps.maxCases) : candidates;

  const cases: OracleAnchoredSnapshotCase[] = [];
  const seen = new Set<string>();
  for (const candidate of limited) {
    const key = `${candidate.type}:${candidate.value}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const built = await buildOracleAnchoredCase(candidate, deps.enrich, capturedAt);
    if (built) cases.push(built);
  }

  return { generatedAt: capturedAt, cases };
}
