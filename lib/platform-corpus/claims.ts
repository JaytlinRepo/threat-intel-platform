/**
 * Class A corpus → NormalizedClaim builders.
 * Hit claims match the live adapter scoring fields (claimType, signal,
 * sourceConfidence, indicatorValue) so a corpus swap is invisible to scoring;
 * assertedAt / observedAt use the snapshot clock (decisions.md §37).
 */

import type { NormalizedClaim } from "@/lib/connectors/types";
import type { IndicatorType } from "@/lib/types";
import { CORPUS_DISPLAY_NAME, type PlatformCorpusId } from "./types";

function snapshotIso(date: Date): string {
  return date.toISOString();
}

export function buildCorpusHitClaim(input: {
  corpusId: PlatformCorpusId;
  indicatorType: IndicatorType;
  indicatorValue: string;
  snapshottedAt: Date;
  memberCount: number;
  firstSeen: Date | null;
  metadata: Record<string, unknown> | null;
}): NormalizedClaim {
  const asOf = snapshotIso(input.snapshottedAt);
  const observedAt = input.firstSeen ? snapshotIso(input.firstSeen) : asOf;
  const malware =
    typeof input.metadata?.malware === "string" ? input.metadata.malware : null;
  const confidence =
    typeof input.metadata?.confidence === "number"
      ? input.metadata.confidence
      : null;

  switch (input.corpusId) {
    case "openphish":
      // Matches lib/connectors/openphish.ts hit claim (scoring fields).
      return {
        externalId: `corpus:openphish:hit:${input.indicatorType}:${input.indicatorValue}`,
        indicatorType: input.indicatorType,
        indicatorValue: input.indicatorValue,
        claimType: "reputation_assertion",
        claimSummary: "Listed on OpenPhish as an active phishing site",
        sourceConfidence: 0.85,
        observedAt: asOf,
        assertedAt: asOf,
        signal: "supporting",
        hints: { tags: ["phishing", "openphish", "corpus-hit"] },
      };
    case "urlhaus":
      return {
        externalId: `corpus:urlhaus:hit:${input.indicatorType}:${input.indicatorValue}`,
        indicatorType: input.indicatorType,
        indicatorValue: input.indicatorValue,
        claimType: "reputation_assertion",
        claimSummary: `URLhaus: malware (online) — present in corpus as of ${asOf}`,
        sourceConfidence: 0.85,
        observedAt,
        assertedAt: asOf,
        signal: "supporting",
        hints: { tags: ["urlhaus", "corpus-hit"] },
      };
    case "threatfox": {
      const level = confidence ?? 90;
      return {
        externalId: `corpus:threatfox:hit:${input.indicatorType}:${input.indicatorValue}`,
        indicatorType: input.indicatorType,
        indicatorValue: input.indicatorValue,
        claimType: "malware_association",
        claimSummary: `ThreatFox: malware · ${malware ?? "unknown malware"} (confidence ${level}%)`,
        sourceConfidence: Math.min(0.95, level / 100),
        observedAt,
        assertedAt: asOf,
        signal: "supporting",
        hints: { tags: ["threatfox", "corpus-hit"] },
      };
    }
    case "malwarebazaar":
      return {
        externalId: `corpus:malwarebazaar:hit:${input.indicatorType}:${input.indicatorValue}`,
        indicatorType: input.indicatorType,
        indicatorValue: input.indicatorValue,
        claimType: "sandbox_detonation",
        claimSummary: `MalwareBazaar: ${malware ?? "unknown"} (corpus hit)`,
        sourceConfidence: 0.8,
        observedAt,
        assertedAt: asOf,
        signal: "supporting",
        hints: { tags: ["malwarebazaar", "corpus-hit"] },
      };
    case "feodo":
      return {
        externalId: `corpus:feodo:hit:${input.indicatorType}:${input.indicatorValue}`,
        indicatorType: input.indicatorType,
        indicatorValue: input.indicatorValue,
        claimType: "malware_association",
        claimSummary: malware
          ? `Feodo Tracker C2: ${malware} (corpus as of ${asOf})`
          : `Feodo Tracker C2 IP (corpus as of ${asOf})`,
        sourceConfidence: 0.9,
        observedAt,
        assertedAt: asOf,
        signal: "supporting",
        hints: { tags: ["feodo", "c2", "corpus-hit"] },
      };
    case "tor_exit":
      return {
        externalId: `corpus:tor_exit:hit:${input.indicatorType}:${input.indicatorValue}`,
        indicatorType: input.indicatorType,
        indicatorValue: input.indicatorValue,
        claimType: "corpus_membership",
        claimSummary: `Present in Tor Project exit list as of ${asOf}.`,
        sourceConfidence: 0.95,
        observedAt: asOf,
        assertedAt: asOf,
        signal: "neutral",
        hints: { tags: ["tor_exit", "corpus-hit", "tor-exit"] },
      };
    default: {
      const _exhaustive: never = input.corpusId;
      throw new Error(`Unknown corpus ${_exhaustive}`);
    }
  }
}

export function buildCorpusMissClaim(input: {
  corpusId: PlatformCorpusId;
  indicatorType: IndicatorType;
  indicatorValue: string;
  snapshottedAt: Date;
  memberCount: number;
}): NormalizedClaim {
  const name = CORPUS_DISPLAY_NAME[input.corpusId];
  const asOf = snapshotIso(input.snapshottedAt);
  return {
    externalId: `corpus:${input.corpusId}:miss:${input.indicatorType}:${input.indicatorValue}`,
    indicatorType: input.indicatorType,
    indicatorValue: input.indicatorValue,
    claimType: "corpus_absence",
    claimSummary: `Not present in ${name} corpus as of ${asOf} (snapshot covers ${input.memberCount.toLocaleString()} indicators).`,
    sourceConfidence: 0.85,
    observedAt: asOf,
    assertedAt: asOf,
    signal: "neutral",
    hints: { tags: [input.corpusId, "corpus-miss"] },
  };
}
