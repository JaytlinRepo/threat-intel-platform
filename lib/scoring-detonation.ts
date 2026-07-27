// Sandbox-detonation evidence contract — the single source of truth shared by
// the WRITER (a detonation connector, e.g. lib/connectors/hatching-triage.ts)
// and the READER (the scoring floor in scoring-assembly-adjustments.ts).
//
// WHY A SHARED MODULE:
//   A detonation report's value is the BEHAVIORS it observed — the sample dropped
//   a payload, contacted C2, installed persistence — not the vendor's rolled-up
//   summary score. To let the scorer act on those behaviors without re-fetching or
//   re-parsing a vendor-specific report, the connector stamps a compact, canonical
//   machine tail into the claim summary and the scorer parses it back out. Both
//   sides MUST agree on the vocabulary and the tail format, so both live here.
//
// This module is source-agnostic: any sandbox connector that emits the `[[det …]]`
// tail participates in the detonation floor. It is pure (imports only ./types) so
// scoring-assembly-adjustments.ts can depend on it without a cycle — the floor
// BAND is returned symbolically and mapped to a score by the caller, which owns
// the SCORE_FLOOR_* constants.

import type { Evidence, IndicatorType } from "./types";

/** Canonical behavior vocabulary. Every key here is THREAT-GRADE: seeing it in a
 *  detonation is, on its own, evidence of malicious execution. Lower-signal
 *  observations (generic discovery, packing, anti-analysis) are deliberately NOT
 *  in this set — they inform SUSPICION but never a high-severity behavior count. */
export type DetonationBehavior =
  | "payload_drop" // wrote/downloaded and ran a second-stage executable
  | "c2" // contacted command-and-control infrastructure
  | "persistence" // installed autostart (run key / scheduled task / service)
  | "injection" // process injection / hollowing / reflective load
  | "credential_access" // stole credentials / browser data / keylogged
  | "ransomware"; // encrypted files / inhibited recovery

/** All behaviors in the vocabulary are high-severity by construction. Kept as an
 *  explicit set so the scorer counts severity from the SAME list the writer uses. */
export const DETONATION_BEHAVIORS: readonly DetonationBehavior[] = [
  "payload_drop",
  "c2",
  "persistence",
  "injection",
  "credential_access",
  "ransomware",
];

const BEHAVIOR_SET = new Set<string>(DETONATION_BEHAVIORS);

/** Verdict derived from the report's OWN behaviors — never the vendor summary. */
export type DetonationVerdict = "malicious" | "suspicious" | "clean";

/** How much malicious weight a detonation carries as a floor DIMENSION. The
 *  composable malicious-evidence floor (scoring-assembly-adjustments.ts) treats a
 *  "malicious" detonation as one INDEPENDENT corroborating dimension (parity with
 *  a meaningful VT consensus) and a "suspicious" one as a medium-only signal.
 *  Symbolic so this module stays free of the SCORE_FLOOR_* numeric constants. */
export type DetonationEvidenceGrade = "malicious" | "suspicious";

export interface ParsedDetonation {
  verdict: DetonationVerdict;
  /** High-severity behaviors observed (subset of DETONATION_BEHAVIORS). */
  behaviors: DetonationBehavior[];
  /** Count of C2 endpoints pulled from an EXTRACTED malware config — the
   *  strongest single signal (a decoded config, not merely a contacted host). */
  c2IocCount: number;
  /** Malware family labels, lowercased. */
  families: string[];
}

/** Sentinel that opens the machine tail. Chosen to be unmistakable in human text
 *  and cheap to regex. Any detonation connector emitting this tail is scorable. */
const DET_STAMP_OPEN = "[[det";
const DET_STAMP_RE = /\[\[det\s+([^\]]*)\]\]/i;

function csv(values: readonly string[]): string {
  return values.join(",");
}

/** Build the full claim summary: a human-readable sentence PLUS the canonical
 *  machine tail the scorer parses. The connector calls this so writer and reader
 *  never drift on the tail format. */
export function stampDetonationSummary(input: {
  vendorLabel: string; // e.g. "Hatching Triage"
  verdict: DetonationVerdict;
  behaviors: DetonationBehavior[];
  families: string[];
  c2IocCount: number;
  score?: number | null;
  signatureCount?: number;
  techniques?: string[];
}): string {
  const verdictWord =
    input.verdict === "malicious"
      ? "malicious"
      : input.verdict === "suspicious"
        ? "suspicious"
        : "no malicious behavior";

  const behaviorPhrase = input.behaviors.length
    ? `· behaviors ${input.behaviors.map((b) => b.replace(/_/g, " ")).join(", ")}`
    : null;

  const human = [
    `${input.vendorLabel}: sandbox detonation — ${verdictWord}`,
    input.score != null ? `(score ${input.score}/10)` : null,
    input.families.length ? `· family ${input.families.slice(0, 3).join(", ")}` : null,
    behaviorPhrase,
    input.c2IocCount > 0 ? `· ${input.c2IocCount} extracted C2` : null,
    input.signatureCount ? `· ${input.signatureCount} signatures` : null,
    input.techniques && input.techniques.length
      ? `· ATT&CK ${input.techniques.slice(0, 6).join(", ")}`
      : null,
  ]
    .filter(Boolean)
    .join(" ");

  // Canonical machine tail. Only high-severity behaviors and extracted-C2 count
  // ride the tail — those are what the floor keys on. Families included for
  // attribution display; suspicion/clean carry an empty behavior list.
  const parts: string[] = [`v=${input.verdict}`];
  if (input.behaviors.length) parts.push(`beh=${csv(input.behaviors)}`);
  if (input.c2IocCount > 0) parts.push(`c2ioc=${input.c2IocCount}`);
  if (input.families.length) parts.push(`fam=${csv(input.families.slice(0, 4))}`);

  return `${human} ${DET_STAMP_OPEN} ${parts.join(" ")}]]`;
}

/** Parse the canonical machine tail back into structured behaviors. Returns null
 *  when the claim carries no detonation tail (so non-detonation evidence is
 *  ignored cheaply). Tolerant of field order and unknown keys. */
export function parseDetonationBehaviors(claimValue: string): ParsedDetonation | null {
  if (!claimValue.includes(DET_STAMP_OPEN)) return null;
  const m = DET_STAMP_RE.exec(claimValue);
  if (!m) return null;

  const fields = new Map<string, string>();
  for (const token of m[1].trim().split(/\s+/)) {
    const eq = token.indexOf("=");
    if (eq <= 0) continue;
    fields.set(token.slice(0, eq).toLowerCase(), token.slice(eq + 1));
  }

  const rawVerdict = fields.get("v");
  const verdict: DetonationVerdict =
    rawVerdict === "malicious" || rawVerdict === "suspicious" || rawVerdict === "clean"
      ? rawVerdict
      : "clean";

  const behaviors = (fields.get("beh") ?? "")
    .split(",")
    .map((b) => b.trim().toLowerCase())
    .filter((b): b is DetonationBehavior => BEHAVIOR_SET.has(b));

  const c2IocCount = Math.max(0, Math.trunc(Number(fields.get("c2ioc") ?? "0")) || 0);

  const families = (fields.get("fam") ?? "")
    .split(",")
    .map((f) => f.trim().toLowerCase())
    .filter(Boolean);

  return { verdict, behaviors, c2IocCount, families };
}

/** The malicious-evidence grade a single parsed detonation carries as a floor
 *  DIMENSION, or null when it corroborates nothing.
 *
 *  - malicious + (≥1 high-sev behavior OR an extracted C2 config) → "malicious".
 *    First-party behavioral proof — one INDEPENDENT corroborating dimension, at
 *    parity with a meaningful VT consensus. A malicious verdict with NO behavior
 *    and NO extracted C2 is evasion-shaped (the sample detected the sandbox and
 *    did nothing observable): it proves nothing, so it grades null — EVASION
 *    DROPS TO NO FLOOR. A bare family label likewise doesn't corroborate a floor
 *    on its own (attribution ≠ observed malicious execution).
 *  - suspicious                                                   → "suspicious".
 *  - clean / evasion-only                                         → null. */
export function detonationGrade(parsed: ParsedDetonation): DetonationEvidenceGrade | null {
  if (parsed.verdict === "malicious") {
    if (parsed.behaviors.length >= 1 || parsed.c2IocCount >= 1) return "malicious";
    return null; // evasion-shaped malicious run — nothing observed, no floor.
  }
  if (parsed.verdict === "suspicious") return "suspicious";
  return null;
}

const GRADE_RANK: Record<DetonationEvidenceGrade, number> = { suspicious: 1, malicious: 2 };

/** The strongest detonation grade across all supporting sandbox_detonation
 *  evidence rows on a hash indicator, or null when none applies. Only hashes are
 *  detonatable, so non-hash indicators never grade here. This is the scorer's
 *  entry point into the composable malicious-evidence floor. */
export function detonationEvidenceGrade(
  indicatorType: IndicatorType,
  evidence: Evidence[]
): DetonationEvidenceGrade | null {
  if (indicatorType !== "hash_sha256" && indicatorType !== "hash_md5") return null;
  let best: DetonationEvidenceGrade | null = null;
  for (const ev of evidence) {
    if (ev.signal !== "supporting" || ev.claimType !== "sandbox_detonation") continue;
    const parsed = parseDetonationBehaviors(ev.claimValue);
    if (!parsed) continue;
    const grade = detonationGrade(parsed);
    if (grade && (best === null || GRADE_RANK[grade] > GRADE_RANK[best])) best = grade;
  }
  return best;
}
