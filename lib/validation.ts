// Three-layer validation — implements §6.2.
// L1: schema at the boundary. L2: content quality. L3: completeness gap detection.
// LLM role is bounded (§6.7) — coach, not gatekeeper. Here, mocked deterministic checks.

import type {
  GapQuestion,
  Indicator,
  IndicatorType,
  SubmissionDraft,
  ValidationFinding,
} from "./types";
import { EXPECTED_EVIDENCE } from "./scoring";
import { normalizeIndicatorValue } from "./indicator-normalize";

// ----- Layer 1: schema validation -----

const PLACEHOLDERS = [
  "tbd",
  "n/a",
  "na",
  "see attached",
  "from report",
  "investigating",
  "?",
  "wip",
  "todo",
  "tba",
  "fill in",
  "various",
  "?",
  "...",
  "—",
  "-",
];

export function validateSchema(draft: SubmissionDraft): ValidationFinding[] {
  const findings: ValidationFinding[] = [];
  const value = normalizeIndicatorValue(draft.indicatorType, draft.value);

  if (!draft.value || !draft.value.trim()) {
    findings.push(blocker("value", "value_required", "Indicator value is required."));
  } else if (!matchesType(draft.indicatorType, value)) {
    findings.push(
      blocker(
        "value",
        "value_format",
        `Value doesn't match the canonical format for ${humanType(draft.indicatorType)}.`
      )
    );
  }

  if (!draft.sourceOfObservation) {
    findings.push(blocker("sourceOfObservation", "source_required", "Source of observation is required."));
  }

  if (!draft.activityTags || draft.activityTags.length === 0) {
    findings.push(
      blocker("activityTags", "activity_required", "Add at least one suspected activity tag.")
    );
  }

  if (!draft.contextOfObservation || !draft.contextOfObservation.trim()) {
    findings.push(
      blocker(
        "contextOfObservation",
        "context_required",
        "Context of observation is required — describe where you saw this and why it's notable."
      )
    );
  }

  return findings;
}

// ----- Layer 2: content quality -----

export function validateContent(draft: SubmissionDraft): ValidationFinding[] {
  const findings: ValidationFinding[] = [];
  const ctx = (draft.contextOfObservation || "").trim();
  const corr = (draft.corroboratingEvidence || "").trim();

  // Minimum substance.
  if (ctx.length > 0 && ctx.length < 40) {
    findings.push(
      warn(
        "contextOfObservation",
        "context_too_short",
        "Context is very short — the next analyst will need to redo your work. Add observation source, activity description, and what made it notable."
      )
    );
  }

  // Placeholder detection.
  if (ctx && isPlaceholder(ctx)) {
    findings.push(
      warn(
        "contextOfObservation",
        "context_placeholder",
        `"${ctx}" looks like a placeholder. Submissions with placeholder context degrade your quality score.`
      )
    );
  }

  // Entropy check — repeated character spam.
  if (ctx.length > 20 && entropy(ctx) < 2.0) {
    findings.push(
      warn(
        "contextOfObservation",
        "context_low_entropy",
        "Context appears to be filler. Replace with actual analytical reasoning."
      )
    );
  }

  // Word count — has to plausibly carry analytical reasoning.
  if (ctx.length >= 40 && ctx.split(/\s+/).length < 8) {
    findings.push(
      warn(
        "contextOfObservation",
        "context_word_count",
        "Context is too sparse to carry analytical reasoning. Consider adding source of observation, activity description, and notability."
      )
    );
  }

  // LLM-as-coach (deterministic mock) — does the narrative answer the structural question?
  // Look for the phrases "observ", "saw", "detected", "alert", "logged", "noticed" as proxies for "where".
  const whereCues = /observ|saw|seen|detected|alert|logged|noticed|caught|appeared/i;
  if (ctx.length >= 40 && !whereCues.test(ctx)) {
    findings.push(
      info(
        "contextOfObservation",
        "context_missing_where",
        "Your narrative doesn't seem to describe where you observed this. Can you add specifics about source of observation?"
      )
    );
  }

  // Corroborating evidence — softly encouraged.
  if (!corr) {
    findings.push(
      info(
        "corroboratingEvidence",
        "corr_missing",
        "Corroborating evidence is optional but recommended — log excerpts, sandbox links, or related indicators help peer reviewers."
      )
    );
  }

  return findings;
}

// ----- Layer 3: completeness gap detection -----
// Real platform runs auto-enrichment synchronously, then computes gaps. Here we simulate.

export function detectGaps(draft: SubmissionDraft): GapQuestion[] {
  const expected = EXPECTED_EVIDENCE[draft.indicatorType] ?? [];
  const gaps: GapQuestion[] = [];

  // Mock: auto-enrichment populates ~60% of expected; the rest is asked.
  // Pick a deterministic subset based on indicator type so the same value reproduces.
  const asks = expected.filter((claim) =>
    ["malware_association", "campaign_association", "human_analyst_assertion", "victimology"].includes(claim)
  );

  for (const claim of asks) {
    const q = gapQuestionForClaim(claim, draft);
    if (q) gaps.push(q);
  }

  return gaps;
}

export function gapQuestionForClaim(claim: string, draft: SubmissionDraft): GapQuestion | null {
  switch (claim) {
    case "malware_association":
      return {
        id: `gap_${claim}`,
        field: "malware_family",
        question:
          "Automated analysis couldn't determine a malware family for this indicator. If you have a hypothesis, please add it.",
        options: ["AsyncRAT", "Cobalt Strike", "Emotet", "IcedID", "Qakbot", "Other / specify"],
      };
    case "campaign_association":
      return {
        id: `gap_${claim}`,
        field: "campaign",
        question:
          "Is this associated with a known campaign or threat actor? Pick from active campaigns or leave unknown.",
        options: ["UNC2452 / Cozy Bear", "Volt Typhoon", "TA505", "FIN7", "Other / specify"],
      };
    case "human_analyst_assertion":
      return {
        id: `gap_${claim}`,
        field: "analyst_assertion",
        question:
          "Summarize the most important analytical claim about this indicator in one sentence (what makes it threat vs. noise).",
      };
    case "victimology":
      return {
        id: `gap_${claim}`,
        field: "victimology",
        question:
          "What sector or asset types appear to be targeted? This helps tune relevance for similar customers.",
        options: ["Financial services", "Healthcare", "Energy", "Government", "Tech / SaaS", "Other / specify"],
      };
    default:
      return null;
  }
}

// ----- helpers -----

export function matchesType(t: IndicatorType, v: string): boolean {
  switch (t) {
    case "ip":
      return /^(\d{1,3}\.){3}\d{1,3}$/.test(v) || /^[0-9a-fA-F:]+$/.test(v);
    case "domain":
      return /^([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/.test(v);
    case "url":
      return /^https?:\/\//i.test(v);
    case "hash_sha256":
      return /^[a-fA-F0-9]{64}$/.test(v);
    case "hash_md5":
      return /^[a-fA-F0-9]{32}$/.test(v);
    case "email":
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  }
}

function humanType(t: IndicatorType): string {
  return {
    ip: "an IP address",
    domain: "a domain",
    url: "a URL (must start with http:// or https://)",
    hash_sha256: "a SHA-256 hash (64 hex chars)",
    hash_md5: "an MD5 hash (32 hex chars)",
    email: "an email address",
  }[t];
}

function isPlaceholder(s: string): boolean {
  const lower = s.toLowerCase().trim();
  if (PLACEHOLDERS.includes(lower)) return true;
  if (lower.length <= 4 && /^[a-z]{1,4}$/.test(lower)) return true;
  return false;
}

function entropy(s: string): number {
  const counts: Record<string, number> = {};
  for (const ch of s.toLowerCase()) counts[ch] = (counts[ch] || 0) + 1;
  const len = s.length;
  let h = 0;
  for (const c of Object.values(counts)) {
    const p = c / len;
    h -= p * Math.log2(p);
  }
  return h;
}

function blocker(field: keyof SubmissionDraft | undefined, code: string, message: string): ValidationFinding {
  return { layer: 1, severity: "block", field, code, message, overridable: false };
}
function warn(field: keyof SubmissionDraft, code: string, message: string): ValidationFinding {
  return { layer: 2, severity: "warn", field, code, message, overridable: true };
}
function info(field: keyof SubmissionDraft, code: string, message: string): ValidationFinding {
  return { layer: 3, severity: "info", field, code, message, overridable: true };
}

export function canProceed(findings: ValidationFinding[]): boolean {
  return !findings.some((f) => f.severity === "block" && !f.overridden);
}
