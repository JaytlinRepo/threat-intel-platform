// Grounding check for LLM-synthesized indicator briefs.
//
// The synthesized `summary`/`headline` are free prose; the `bullets` are the
// evidence-bound layer (each is prompted to lead with a checkable fact). In
// practice the summary drifts toward INFLATION relative to the bullets — the two
// observed failure modes are:
//   1. a detection COUNT the bullets don't carry (e.g. "38 of 59 flagging as
//      malicious", where 38 is malicious+suspicious relabeled as malicious), and
//   2. a corroboration count invented in the summary (e.g. "4 OTX pulses
//      corroborate" — OTX contributes no scoring dimension) that no bullet states.
//
// This module treats that drift as a BUG CLASS with a deterministic gate: the
// bullets are the only permitted factual substrate for the summary, and any VT
// malicious count is checked against the source-of-truth vendor fact. A brief
// that asserts an unsupported claim FAILS grounding, and the caller falls back to
// the deterministic (never-inflating) brief. Pure + side-effect free.

import type { IndicatorAgentBrief, IndicatorBriefToolContext } from "./indicator-brief-types";
import { parseVtAnalysisStatsFromClaim } from "./vt-reputation";

export interface BriefGroundingResult {
  grounded: boolean;
  violations: string[];
}

/**
 * Recover VirusTotal's malicious count from the structured vendor facts. The
 * fact builder strips the "VirusTotal:" prefix that the stats parser keys on, so
 * each candidate line is re-prefixed before parsing.
 */
function recoverVtMalicious(
  ctx: IndicatorBriefToolContext
): { malicious: number; total: number } | null {
  const vt = ctx.vendorEnrichmentFacts.find(
    (f) => f.kind === "virustotal" || /virustotal/i.test(f.vendor)
  );
  if (!vt) return null;
  for (const line of [vt.summary, ...vt.details]) {
    if (!line) continue;
    const stats = parseVtAnalysisStatsFromClaim(
      /^virustotal:/i.test(line) ? line : `VirusTotal: ${line}`
    );
    if (stats) {
      const total =
        stats.malicious + stats.suspicious + stats.harmless + stats.undetected;
      return { malicious: stats.malicious, total };
    }
  }
  return null;
}

/** Whole-number tokens that appear inside detection/corroboration phrasing. */
function detectionNumbersIn(text: string): string[] {
  const out = new Set<string>();
  // "N of M" / "N/M"
  for (const m of text.matchAll(/\b(\d+)\s*(?:of|\/)\s*(\d+)\b/gi)) {
    out.add(m[1]);
    out.add(m[2]);
  }
  // "N [up to 2 words] engines|vendors|detections|pulses|reports|sources"
  // (allows an intervening qualifier, e.g. "4 OTX pulses", "3 AV vendors").
  for (const m of text.matchAll(
    /\b(\d+)(?:\s+\w+){0,2}\s+(?:engines?|vendors?|detections?|pulses?|reports?|sources?)\b/gi
  )) {
    out.add(m[1]);
  }
  return [...out];
}

/** Numbers labeled "malicious" (a count, not a percentage) in the given text. */
function maliciousCountClaims(text: string): number[] {
  const out: number[] = [];
  // A number tied to "malicious" ONLY through detection connectors — "N malicious",
  // "N of M engines flag(ging) [this] [as] malicious", "N vendors marked malicious".
  // Deliberately tight: it must NOT match a total that merely shares a sentence with
  // "malicious" (e.g. "59 engines flag this hash malicious" reads 59 as the panel,
  // not the malicious count). Skips "70% malicious" (a ratio).
  const re =
    /\b(\d+)(?!\s*%)\s*(?:of\s+\d+\s+)?(?:engines?\s+|vendors?\s+)?(?:flag\w*\s+(?:it\s+|this\s+)?(?:as\s+)?|as\s+|marked\s+(?:as\s+)?|deemed\s+|detections?\s+)?malicious\b/gi;
  for (const m of text.matchAll(re)) {
    out.push(Number(m[1]));
  }
  return out;
}

/**
 * Fail a brief whose summary/headline asserts a detection or corroboration claim
 * the bullets don't carry, or a malicious count above VirusTotal's actual figure.
 */
export function checkBriefGrounding(
  brief: IndicatorAgentBrief,
  ctx: IndicatorBriefToolContext
): BriefGroundingResult {
  const violations: string[] = [];
  const claimText = `${brief.headline} ${brief.summary}`;
  const bulletsText = brief.bullets.join(" \n ");

  // Rule 1 — the bullets are the only permitted factual source: every detection
  // number the summary/headline cites must appear (as a standalone token) in a
  // bullet. A number the summary invents, or a relabeled count that differs from
  // the accurate bullet, will be absent.
  for (const n of detectionNumbersIn(claimText)) {
    if (!new RegExp(`\\b${n}\\b`).test(bulletsText)) {
      violations.push(
        `summary/headline cites "${n}" in a detection claim not present in any bullet`
      );
    }
  }

  // Rule 2 — a malicious COUNT above VirusTotal's real malicious figure is
  // inflation (typically malicious+suspicious relabeled as malicious).
  const vt = recoverVtMalicious(ctx);
  if (vt) {
    for (const claimed of maliciousCountClaims(claimText)) {
      if (claimed > vt.malicious) {
        violations.push(
          `claims ${claimed} malicious; VirusTotal reports ${vt.malicious} malicious of ${vt.total} engines`
        );
      }
    }
  }

  return { grounded: violations.length === 0, violations };
}
