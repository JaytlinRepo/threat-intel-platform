// One-glance verdict narrative — top lifts + one holdback from Layer-1 factors.
// Pure factor math; never dumps raw OTX pulse titles into the sentence.

import { bucketFromScore, bucketLabel } from "./scoring";
import type { Evidence, Source, Verdict, VerdictFactor } from "./types";

const MAX_LIFTED = 2;
const MAX_PHRASE_LEN = 72;

export interface VerdictGlanceFactor {
  sourceName: string;
  phrase: string;
  contribution: number;
}

export interface VerdictGlance {
  /** Compact analyst sentence, e.g. "Medium: VirusTotal 8/91 and OTX … lifted it; … held it down." */
  line: string;
  bucketLabel: string;
  lifted: VerdictGlanceFactor[];
  heldBack: VerdictGlanceFactor | null;
}

function sourceName(factor: VerdictFactor, sources: Record<string, Source>): string {
  return sources[factor.sourceId]?.name ?? factor.sourceId;
}

/** Drop semicolon-joined pulse title lists and keep structured OTX markers. */
export function sanitizeClaimSnippet(claimValue: string): string {
  const withoutPulseList = claimValue
    .split(" · ")
    .filter((segment) => !segment.includes("; "))
    .join(" · ");
  return withoutPulseList.trim();
}

function shortClaimPhrase(claimValue: string | undefined, sourceNameLabel: string): string | null {
  if (!claimValue) return null;
  const cleaned = sanitizeClaimSnippet(claimValue);

  const vt = cleaned.match(
    /VirusTotal:\s*(\d+)\s+malicious(?:\s*·\s*(\d+)\s+suspicious)?.*?(\d+)\s+engines/i
  );
  if (vt) {
    const malicious = Number(vt[1]);
    const suspicious = vt[2] ? Number(vt[2]) : 0;
    const total = Number(vt[3]);
    const flagged = malicious + suspicious;
    return `${sourceNameLabel} ${flagged}/${total}`;
  }

  const abuse = cleaned.match(/AbuseIPDB:\s*(\d+)%\s+abuse confidence(?:\s*·\s*([^·]+))?/i);
  if (abuse) {
    const pct = abuse[1];
    const rest = (abuse[2] ?? "").trim();
    if (/no reports/i.test(rest) || pct === "0") {
      return `${sourceNameLabel} 0%`;
    }
    if (/single reporter|1 report/i.test(rest)) {
      return `${sourceNameLabel} ${pct}% (single reporter)`;
    }
    const reportMatch = rest.match(/(\d+)\s+reports?/i);
    if (reportMatch) {
      return `${sourceNameLabel} ${pct}% (${reportMatch[1]} reports)`;
    }
    return `${sourceNameLabel} ${pct}%`;
  }

  const otxPulses = cleaned.match(/(\d+)\s+community pulse/i);
  if (otxPulses || /^OTX:/i.test(cleaned)) {
    const parts: string[] = [];
    if (otxPulses) {
      parts.push(`${otxPulses[1]} pulse${otxPulses[1] === "1" ? "" : "s"}`);
    }
    const malware = cleaned.match(/malware:\s*([^·]+)/i);
    if (malware) parts.push(malware[1].trim());
    const adversary = cleaned.match(/adversary:\s*([^·]+)/i);
    if (adversary) parts.push(adversary[1].trim());
    const attack = cleaned.match(/ATT&CK:\s*([^·]+)/i);
    if (attack) parts.push(`ATT&CK ${attack[1].trim()}`);
    if (parts.length === 0) return `${sourceNameLabel} community pulses`;
    return `${sourceNameLabel} ${parts.join(" · ")}`;
  }

  const gn = cleaned.match(/GreyNoise:\s*([^·]+)/i);
  if (gn) {
    return `${sourceNameLabel} ${gn[1].trim()}`;
  }

  // Strip vendor prefix and take first segment only.
  const stripped = cleaned.replace(/^[^:]+:\s*/, "").split(" · ")[0]?.trim() ?? "";
  if (!stripped) return null;
  if (stripped.length <= MAX_PHRASE_LEN) return `${sourceNameLabel} ${stripped}`;
  return `${sourceNameLabel} ${stripped.slice(0, MAX_PHRASE_LEN - 1)}…`;
}

function factorPhrase(
  factor: VerdictFactor,
  sources: Record<string, Source>,
  evidenceById?: Record<string, Evidence>
): VerdictGlanceFactor {
  const name = sourceName(factor, sources);
  const evidence = evidenceById?.[factor.evidenceId];
  const fromClaim = shortClaimPhrase(evidence?.claimValue, name);
  if (fromClaim) {
    return { sourceName: name, phrase: fromClaim, contribution: factor.contribution };
  }
  // Fall back to explanation without dumping long claim text.
  const via = factor.explanation.includes("(related infrastructure)")
    ? " (related)"
    : "";
  return {
    sourceName: name,
    phrase: `${name}${via}`,
    contribution: factor.contribution,
  };
}

function joinLifted(phrases: string[]): string {
  if (phrases.length === 0) return "";
  if (phrases.length === 1) return phrases[0];
  return `${phrases[0]} and ${phrases[1]}`;
}

/**
 * Build the one-glance “why” line from Layer-1 contributions.
 * Top 2 positive factors (by contribution) + the strongest negative holdback.
 */
export function formatVerdictGlanceWhy(
  verdict: Verdict,
  sources: Record<string, Source>,
  evidenceById?: Record<string, Evidence>
): VerdictGlance {
  const label = bucketLabel(bucketFromScore(verdict.score));
  const sorted = [...verdict.decomposition].sort(
    (a, b) => Math.abs(b.contribution) - Math.abs(a.contribution)
  );

  const liftedFactors = sorted
    .filter((factor) => factor.contribution > 0)
    .slice(0, MAX_LIFTED)
    .map((factor) => factorPhrase(factor, sources, evidenceById));

  const holdbackFactor = sorted.find((factor) => factor.contribution < 0);
  const heldBack = holdbackFactor
    ? factorPhrase(holdbackFactor, sources, evidenceById)
    : null;

  if (liftedFactors.length === 0 && !heldBack) {
    return {
      line: `${label}: limited directional evidence — treat score with extra caution.`,
      bucketLabel: label,
      lifted: [],
      heldBack: null,
    };
  }

  const liftedText = joinLifted(liftedFactors.map((f) => f.phrase));
  let line: string;
  if (liftedFactors.length > 0 && heldBack) {
    line = `${label}: ${liftedText} lifted it; ${heldBack.phrase} held it down.`;
  } else if (liftedFactors.length > 0) {
    line = `${label}: ${liftedText} lifted it.`;
  } else {
    line = `${label}: ${heldBack!.phrase} held it down.`;
  }

  return {
    line,
    bucketLabel: label,
    lifted: liftedFactors,
    heldBack,
  };
}

/** Convenience when callers have an evidence array instead of an id map. */
export function formatVerdictGlanceWhyFromEvidence(
  verdict: Verdict,
  sources: Record<string, Source>,
  evidence: Evidence[]
): VerdictGlance {
  const evidenceById = Object.fromEntries(evidence.map((row) => [row.id, row]));
  return formatVerdictGlanceWhy(verdict, sources, evidenceById);
}
