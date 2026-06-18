// §6.7 — LLM as coach, never as gatekeeper, never as content generator.
//
// In production this calls Azure OpenAI deployed inside the tenant subscription
// (gpt-4o-mini class per §12.5) for three bounded tasks:
//   1. Quality assessment — does the narrative substantively answer "where /
//      what / why"?
//   2. Reference resolution — entity names mentioned in the narrative resolved
//      against the platform's known entities (threat groups, campaigns,
//      malware families).
//   3. Gap question generation — when auto-enrichment can't fill a slot,
//      phrase the targeted question naturally.
//
// The LLM:
//   - never generates analytical content
//   - never makes the submission decision (coach, not gatekeeper)
//   - never modifies submitter input (preserved verbatim)
//
// Deterministic stand-in when Azure is unavailable. Azure path: lib/coach-llm.ts.

import type { SubmissionDraft, ThreatGroup } from "./types";

export interface CoachAssessment {
  /** 0..100 — overall quality the coach perceives in the narrative. */
  score: number;
  /** Per-question coverage — which of "where / what / why / so-what" the narrative addresses. */
  coverage: { question: string; addressed: boolean; suggestion?: string }[];
  /** Free-form coach observations — short, actionable. Never analytical content. */
  observations: string[];
  /** Entities the coach attempted to resolve against the platform's known entities. */
  resolvedReferences: ResolvedReference[];
  /** Unresolved entity mentions — prompt the submitter to disambiguate. */
  unresolvedReferences: string[];
  /** True when the narrative is empty / too short for assessment. */
  insufficient: boolean;
}

export interface ResolvedReference {
  mention: string;
  resolvedTo: { kind: "threat_group" | "malware_family"; canonicalName: string; id?: string };
  /** "exact" — case-insensitive equality; "alias" — matched via aliases; "fuzzy" — substring/edit-distance */
  matchKind: "exact" | "alias" | "fuzzy";
}

// Common malware families the coach knows about. In production this comes
// from a maintained taxonomy; for the prototype it's a static set.
export const KNOWN_MALWARE_FAMILIES = [
  "Cobalt Strike",
  "IcedID",
  "Emotet",
  "Qakbot",
  "TrickBot",
  "BumbleBee",
  "BlackBasta",
  "LockBit",
  "Conti",
  "Pikabot",
  "Snake",
];

const KNOWN_MALWARE = KNOWN_MALWARE_FAMILIES;

export function assessNarrative(
  draft: SubmissionDraft,
  threatGroups: ThreatGroup[]
): CoachAssessment {
  const ctx = (draft.contextOfObservation || "").trim();
  if (ctx.length < 20) {
    return {
      score: 0,
      coverage: [],
      observations: [],
      resolvedReferences: [],
      unresolvedReferences: [],
      insufficient: true,
    };
  }

  const lower = ctx.toLowerCase();
  const coverage = [
    {
      question: "Where you observed this",
      addressed: /\b(observ|saw|seen|detected|alert|logged|noticed|caught|appeared|sandbox|edr|siem|log|email gateway|firewall|proxy)\b/i.test(
        ctx
      ),
      suggestion:
        "Add the specific control / log source that surfaced it (e.g. Sentinel KQL, Defender alert, Proofpoint sandbox).",
    },
    {
      question: "What activity was associated with it",
      addressed: /\b(beacon|c2|command|control|phish|scan|exfil|harvest|exploit|lateral|credential|malware|payload|delivery|dropper)\b/i.test(
        ctx
      ),
      suggestion:
        "Name the activity character explicitly — beaconing, credential harvesting, exfiltration, etc.",
    },
    {
      question: "What made it notable",
      addressed:
        /\b(unusual|anomal|first time|atypical|outside hours|spike|matches|attribut|campaign|targeted)\b/i.test(
          ctx
        ) || ctx.split(/\s+/).length > 25,
      suggestion:
        "Briefly: what about this is worth the next analyst's time? Match an IR? Anomalous? Targeted?",
    },
  ];

  const observations: string[] = [];

  // Encourage TTPs / techniques where missing
  if (!/T1\d{3}/.test(ctx) && coverage[1].addressed) {
    observations.push(
      "Consider linking to a MITRE ATT&CK technique ID — it makes the case template prefill more accurate."
    );
  }
  // Encourage hedging language when ctx is short on uncertainty
  if (/\b(definitely|certainly|obviously)\b/i.test(ctx)) {
    observations.push(
      "Hedge language flagged: 'definitely / certainly / obviously'. Consider rephrasing with the supporting evidence ('the X log shows…')."
    );
  }
  // Compliment short, specific narratives
  if (ctx.split(/\s+/).length >= 20 && ctx.split(/\s+/).length < 60 && coverage.every((c) => c.addressed)) {
    observations.push("Narrative is concise and answers all three structural questions. Good submission shape.");
  }

  // Reference resolution — try to bind threat-group + malware mentions
  const resolved: ResolvedReference[] = [];
  const unresolved: string[] = [];

  for (const g of threatGroups) {
    const all = [g.canonicalName, ...g.aliases];
    for (const name of all) {
      if (lower.includes(name.toLowerCase())) {
        const exact = name.toLowerCase() === g.canonicalName.toLowerCase();
        if (!resolved.find((r) => r.resolvedTo.id === g.id)) {
          resolved.push({
            mention: name,
            resolvedTo: { kind: "threat_group", canonicalName: g.canonicalName, id: g.id },
            matchKind: exact ? "exact" : "alias",
          });
        }
      }
    }
  }
  for (const m of KNOWN_MALWARE) {
    if (lower.includes(m.toLowerCase())) {
      if (!resolved.find((r) => r.resolvedTo.canonicalName === m && r.resolvedTo.kind === "malware_family")) {
        resolved.push({
          mention: m,
          resolvedTo: { kind: "malware_family", canonicalName: m },
          matchKind: "exact",
        });
      }
    }
  }

  // Look for capitalized multi-word terms that could be entity refs but didn't bind
  const candidates = (ctx.match(/\b[A-Z][a-zA-Z]+(?:\s[A-Z][a-zA-Z]+){0,2}\b/g) ?? []).filter(
    (m) => m.length >= 4 && !resolved.find((r) => r.mention.toLowerCase() === m.toLowerCase())
  );
  for (const cand of candidates) {
    if (cand.split(/\s+/).every((tok) => COMMON_WORDS.has(tok.toLowerCase()))) continue;
    if (cand.length > 30) continue;
    if (!unresolved.includes(cand)) unresolved.push(cand);
  }

  // Score the assessment: coverage weight 60, references weight 20, observations bonus 20
  const coverageScore = (coverage.filter((c) => c.addressed).length / coverage.length) * 60;
  const refScore = resolved.length === 0 ? 10 : Math.min(20, 10 + resolved.length * 4);
  const bonusScore = observations.some((o) => o.startsWith("Narrative is concise")) ? 20 : 12;
  const score = Math.round(coverageScore + refScore + bonusScore);

  return {
    score,
    coverage,
    observations,
    resolvedReferences: resolved,
    unresolvedReferences: unresolved.slice(0, 5),
    insufficient: false,
  };
}

const COMMON_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "this",
  "that",
  "into",
  "after",
  "before",
  "above",
  "over",
  "under",
  "when",
  "while",
  "during",
  "across",
  "around",
  "via",
  "but",
  "yet",
]);
