/**
 * Synthetic temporal corpus for validating the outcome-ledger MACHINERY end to
 * end before real feed-history exists. Each indicator has a hidden true label,
 * multi-source evidence at T that is CORRELATED-with-noise to the truth (so
 * scoring is non-trivial and calibration is meaningful), and a held-out oracle
 * reveal at T+N. Deterministic (seeded) so runs are reproducible.
 *
 * The real system replaces this generator with the persisted verdict ledger +
 * live oracle-feed join; every downstream metric consumes the same shapes.
 */

import type { Evidence, Indicator, IndicatorType, Source } from "@/lib/types";
import type { OracleOutcome } from "./ledger";

export interface OutcomeCase {
  indicator: Indicator;
  /** Evidence available at scoring time T (may include oracle-source claims,
   *  which the scorer strips — validates the held-out principle). */
  evidence: Evidence[];
  scoredAt: string;
  oracle: OracleOutcome;
  trueLabel: "malicious" | "benign";
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SCORING_SOURCES: Source[] = [
  { id: "src_vt", name: "VirusTotal", category: "vendor", reliability: 0.7, agreementWith: {}, independentDimension: "av_aggregator", description: "" },
  { id: "src_greynoise", name: "GreyNoise", category: "vendor", reliability: 0.94, agreementWith: {}, independentDimension: "internet_scanning", description: "" },
  { id: "src_abuseipdb", name: "AbuseIPDB", category: "vendor", reliability: 0.78, agreementWith: {}, independentDimension: "community_reports", description: "" },
  { id: "src_otx", name: "AlienVault OTX", category: "open_source", reliability: 0.55, agreementWith: {}, independentDimension: "open_community", description: "" },
  { id: "src_mandiant", name: "Mandiant", category: "feed", reliability: 0.86, agreementWith: {}, independentDimension: "commercial_intel_b", description: "" },
  { id: "src_recordedfuture", name: "Recorded Future", category: "feed", reliability: 0.81, agreementWith: {}, independentDimension: "commercial_intel_a", description: "" },
];

const ORACLE_SOURCES: Source[] = [
  { id: "src_cisa_kev", name: "CISA KEV", category: "feed", reliability: 0.95, agreementWith: {}, independentDimension: "cisa_kev", description: "" },
  { id: "src_abuse_ch", name: "abuse.ch", category: "open_source", reliability: 0.72, agreementWith: {}, independentDimension: "urlhaus", description: "" },
  { id: "src_sinkhole", name: "Sinkhole", category: "feed", reliability: 0.9, agreementWith: {}, independentDimension: "sinkhole", description: "" },
  { id: "src_blocklist", name: "Blocklists", category: "feed", reliability: 0.9, agreementWith: {}, independentDimension: "blocklist", description: "" },
  { id: "src_toplist", name: "Umbrella Top Sites", category: "feed", reliability: 0.92, agreementWith: {}, independentDimension: "toplist", description: "" },
  { id: "src_riot", name: "GreyNoise RIOT", category: "vendor", reliability: 0.93, agreementWith: {}, independentDimension: "riot", description: "" },
];

export function outcomeCorpusSources(): Record<string, Source> {
  const out: Record<string, Source> = {};
  for (const s of [...SCORING_SOURCES, ...ORACLE_SOURCES]) out[s.id] = s;
  return out;
}

const TYPES: IndicatorType[] = ["ip", "domain", "hash_sha256"];
const DAY_MS = 24 * 60 * 60 * 1000;
const BASE_T = new Date("2026-03-01T00:00:00.000Z").getTime();

function pick<T>(arr: T[], r: () => number): T {
  return arr[Math.floor(r() * arr.length)];
}

export interface OutcomeCorpusOptions {
  n?: number;
  seed?: number;
  maliciousRate?: number;
}

export function buildSyntheticOutcomeCorpus(options: OutcomeCorpusOptions = {}): OutcomeCase[] {
  const n = options.n ?? 1000;
  const r = mulberry32(options.seed ?? 20260716);
  const maliciousRate = options.maliciousRate ?? 0.32;
  const cases: OutcomeCase[] = [];

  for (let i = 0; i < n; i += 1) {
    const type = TYPES[i % TYPES.length];
    const malicious = r() < maliciousRate;
    const id = `oc_${i}`;
    const value =
      type === "ip"
        ? `${1 + Math.floor(r() * 223)}.${Math.floor(r() * 255)}.${Math.floor(r() * 255)}.${1 + Math.floor(r() * 254)}`
        : type === "domain"
          ? `host${i}.example${Math.floor(r() * 9)}.net`
          : Array.from({ length: 64 }, () => "0123456789abcdef"[Math.floor(r() * 16)]).join("");

    // Score-time is spread over ~60 days so lead-time math is realistic.
    const scoredAtMs = BASE_T + Math.floor(r() * 60) * DAY_MS;
    const scoredAt = new Date(scoredAtMs).toISOString();

    // Multi-source evidence at T (2–4 distinct scoring sources).
    const nSources = 2 + Math.floor(r() * 3);
    const chosen = [...SCORING_SOURCES].sort(() => r() - 0.5).slice(0, nSources);
    const evidence: Evidence[] = [];
    let e = 0;
    for (const source of chosen) {
      // Truth-correlated with ~12% flip noise → non-separable, realistic.
      const flips = r() < 0.12;
      const wantsSupporting = malicious !== flips;
      const claimType = r() < 0.65 ? "reputation_assertion" : "malware_association";
      const signal: Evidence["signal"] = wantsSupporting
        ? "supporting"
        : source.id === "src_greynoise"
          ? "contradicting"
          : r() < 0.5
            ? "contradicting"
            : "neutral";
      const conf = wantsSupporting ? 0.5 + 0.5 * r() : 0.15 + 0.35 * r();
      evidence.push(mkEvidence(id, `${id}_e${e++}`, source.id, claimType, signal, conf, scoredAt));
    }
    // For some malicious cases, an oracle feed already has a claim at T — the
    // scorer MUST strip it (leakage guard). This validates stripOracleEvidence.
    if (malicious && r() < 0.2) {
      evidence.push(
        mkEvidence(id, `${id}_leak`, "src_blocklist", "reputation_assertion", "supporting", 0.95, scoredAt)
      );
    }

    const indicator = mkIndicator(id, type, value, scoredAt);

    // Held-out oracle reveal at T+N.
    let oracle: OracleOutcome = { indicatorId: id, disposition: "unrevealed", revealingSources: [] };
    if (malicious && r() < 0.7) {
      const leadDays = 1 + Math.floor(r() * 44);
      oracle = {
        indicatorId: id,
        disposition: "confirmed_malicious",
        revealedAt: new Date(scoredAtMs + leadDays * DAY_MS).toISOString(),
        revealingSources: [pick(["src_cisa_kev", "src_abuse_ch", "src_sinkhole", "src_blocklist"], r)],
      };
    } else if (!malicious && r() < 0.4) {
      const leadDays = 1 + Math.floor(r() * 30);
      oracle = {
        indicatorId: id,
        disposition: "confirmed_benign",
        revealedAt: new Date(scoredAtMs + leadDays * DAY_MS).toISOString(),
        revealingSources: [pick(["src_toplist", "src_riot"], r)],
      };
    }

    cases.push({ indicator, evidence, scoredAt, oracle, trueLabel: malicious ? "malicious" : "benign" });
  }

  return cases;
}

function mkEvidence(
  subjectId: string,
  id: string,
  sourceId: string,
  claimType: Evidence["claimType"],
  signal: Evidence["signal"],
  sourceConfidence: number,
  at: string
): Evidence {
  return {
    id,
    subjectId,
    subjectKind: "indicator",
    claimType,
    claimValue: `${sourceId} ${signal}`,
    sourceId,
    sourceConfidence,
    observedAt: at,
    assertedAt: at,
    isTransitive: false,
    chainOfCustody: [],
    signal,
  };
}

function mkIndicator(id: string, type: IndicatorType, value: string, at: string): Indicator {
  return {
    id,
    type,
    value,
    state: "published",
    createdAt: at,
    submittedBy: "outcome_corpus",
    sensitivity: "TLP:AMBER",
    activityClass: "unknown",
    tags: [],
    threatGroupIds: [],
    campaignIds: [],
    internalObservation: false,
    isMassScanner: false,
    internalObservationCount: 0,
  };
}
