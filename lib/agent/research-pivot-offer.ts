/**
 * Research pivot offers — conversational follow-ups from entities found in tool
 * claims and open-web citations, instead of generic UI navigation hints.
 */

import type { AgentWebCitation } from "./types";
import type { AgentResearchClaim } from "./research-tools/types";
import { joinAgentSections } from "./reply-presentation";

export type ResearchPivotKind =
  | "ioc"
  | "technique"
  | "cve"
  | "threat_actor"
  | "malware"
  | "source";

export type ResearchPivotHint = {
  kind: ResearchPivotKind;
  label: string;
  prompt: string;
};

const TECHNIQUE_RE = /\bT\d{4}(?:\.\d+)?\b/gi;
const CVE_RE = /\bCVE-\d{4}-\d+\b/gi;
const IP_RE = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
const DOMAIN_RE = /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}\b/gi;
const HASH_RE = /\b[a-f0-9]{32,64}\b/gi;
const ACTOR_RE =
  /\b(?:APT\d+|FIN\d+|UNC\d+|TA\d+|Lazarus|Scattered Spider|APT29|APT28|Cozy Bear|Fancy Bear|Midnight Blizzard)\b/gi;

const DOMAIN_BLOCKLIST = new Set([
  "attack.mitre.org",
  "mitre.org",
  "virustotal.com",
  "example.com",
  "duckduckgo.com",
  "google.com",
]);

const KIND_PRIORITY: Record<ResearchPivotKind, number> = {
  ioc: 0,
  technique: 1,
  threat_actor: 2,
  malware: 3,
  cve: 4,
  source: 5,
};

function normalizeKey(value: string): string {
  return value.trim().toLowerCase();
}

function isBlockedDomain(domain: string): boolean {
  const lower = domain.toLowerCase();
  return DOMAIN_BLOCKLIST.has(lower) || lower.endsWith(".mitre.org");
}

function questionMentionsEntity(question: string, entity: string): boolean {
  const q = question.toLowerCase();
  const e = entity.toLowerCase();
  if (q.includes(e)) return true;
  if (e.length >= 8 && q.includes(e.slice(0, 8))) return true;
  return false;
}

function matchesActorLabel(label: string): boolean {
  return /\b(?:APT\d+|FIN\d+|UNC\d+|TA\d+|Lazarus|Scattered Spider|APT29|APT28|Cozy Bear|Fancy Bear|Midnight Blizzard)\b/i.test(
    label
  );
}

function matchesTechniqueId(label: string): boolean {
  return /\bT\d{4}(?:\.\d+)?\b/i.test(label);
}

function pushHint(
  hints: ResearchPivotHint[],
  seen: Set<string>,
  hint: ResearchPivotHint,
  question: string,
  excludeIoc?: string
): void {
  const key = `${hint.kind}:${normalizeKey(hint.label)}`;
  if (seen.has(key)) return;
  if (hint.kind === "ioc" && excludeIoc && normalizeKey(hint.label) === normalizeKey(excludeIoc)) {
    return;
  }
  if (questionMentionsEntity(question, hint.label)) return;
  seen.add(key);
  hints.push(hint);
}

function extractFromAssociatedIocClaims(
  claims: AgentResearchClaim[],
  hints: ResearchPivotHint[],
  seen: Set<string>,
  question: string,
  excludeIoc?: string
): void {
  for (const claim of claims) {
    if (!/^associated_ioc_\d+$/.test(claim.id)) continue;
    const backtick = claim.fact.match(/`([^`]+)`/);
    const value = backtick?.[1]?.trim();
    if (!value) continue;
    pushHint(
      hints,
      seen,
      {
        kind: "ioc",
        label: value,
        prompt: `look up ${value}`,
      },
      question,
      excludeIoc
    );
  }
}

function extractTechniques(
  text: string,
  hints: ResearchPivotHint[],
  seen: Set<string>,
  question: string
): void {
  for (const match of text.matchAll(TECHNIQUE_RE)) {
    const id = match[0].toUpperCase();
    pushHint(
      hints,
      seen,
      { kind: "technique", label: id, prompt: `explain ${id}` },
      question
    );
  }
}

function extractCves(
  text: string,
  hints: ResearchPivotHint[],
  seen: Set<string>,
  question: string
): void {
  for (const match of text.matchAll(CVE_RE)) {
    const id = match[0].toUpperCase();
    pushHint(
      hints,
      seen,
      { kind: "cve", label: id, prompt: `what is ${id}` },
      question
    );
  }
}

function extractIocsFromText(
  text: string,
  hints: ResearchPivotHint[],
  seen: Set<string>,
  question: string,
  excludeIoc?: string
): void {
  for (const match of text.matchAll(IP_RE)) {
    pushHint(
      hints,
      seen,
      { kind: "ioc", label: match[0], prompt: `look up ${match[0]}` },
      question,
      excludeIoc
    );
  }
  for (const match of text.matchAll(HASH_RE)) {
    const hash = match[0];
    if (hash.length < 32) continue;
    pushHint(
      hints,
      seen,
      { kind: "ioc", label: hash, prompt: `look up ${hash}` },
      question,
      excludeIoc
    );
  }
  for (const match of text.matchAll(DOMAIN_RE)) {
    const domain = match[0];
    if (isBlockedDomain(domain)) continue;
    pushHint(
      hints,
      seen,
      { kind: "ioc", label: domain, prompt: `look up ${domain}` },
      question,
      excludeIoc
    );
  }
}

function extractActors(
  text: string,
  hints: ResearchPivotHint[],
  seen: Set<string>,
  question: string
): void {
  for (const match of text.matchAll(ACTOR_RE)) {
    const label = match[0];
    pushHint(
      hints,
      seen,
      {
        kind: "threat_actor",
        label,
        prompt: `tell me about ${label}`,
      },
      question
    );
  }
}

function extractMalwareFromBold(
  text: string,
  hints: ResearchPivotHint[],
  seen: Set<string>,
  question: string
): void {
  if (!/\b(malware|ransomware|trojan|stealer|rat|loader|backdoor)\b/i.test(text)) return;
  for (const match of text.matchAll(/\*\*([^*]{3,40})\*\*/g)) {
    const label = match[1]?.trim();
    if (!label || matchesActorLabel(label) || matchesTechniqueId(label)) continue;
    if (/^(domain|ip|hash|url)$/i.test(label)) continue;
    pushHint(
      hints,
      seen,
      {
        kind: "malware",
        label,
        prompt: `tell me about ${label} malware`,
      },
      question
    );
  }
}

function extractSourcesFromCitations(
  citations: AgentWebCitation[],
  hints: ResearchPivotHint[],
  seen: Set<string>,
  question: string
): void {
  for (const citation of citations) {
    const title = citation.title.trim();
    if (!title.includes("·")) continue;
    const source = title.split("·")[0]?.trim();
    if (!source || source.length > 32) continue;
    if (/duckduckgo|google|open web|threat reports/i.test(source)) continue;
    pushHint(
      hints,
      seen,
      {
        kind: "source",
        label: source,
        prompt: `search the web for more from ${source} on this topic`,
      },
      question
    );
  }
}

export function extractResearchPivotHints(input: {
  claims?: AgentResearchClaim[];
  citations?: AgentWebCitation[];
  question: string;
  excludeIoc?: string;
}): ResearchPivotHint[] {
  const hints: ResearchPivotHint[] = [];
  const seen = new Set<string>();
  const claims = input.claims ?? [];
  const citations = input.citations ?? [];
  const corpus = [
    ...claims.map((claim) => claim.fact),
    ...citations.map((citation) => [citation.title, citation.snippet].filter(Boolean).join(" ")),
  ].join("\n");

  extractFromAssociatedIocClaims(claims, hints, seen, input.question, input.excludeIoc);
  extractTechniques(corpus, hints, seen, input.question);
  extractCves(corpus, hints, seen, input.question);
  extractActors(corpus, hints, seen, input.question);
  extractMalwareFromBold(corpus, hints, seen, input.question);
  extractIocsFromText(corpus, hints, seen, input.question, input.excludeIoc);
  extractSourcesFromCitations(citations, hints, seen, input.question);

  for (const tool of claims) {
    if (tool.id.startsWith("tg_") && tool.fact.includes("**")) {
      const name = tool.fact.match(/\*\*([^*]+)\*\*/)?.[1];
      if (name) {
        pushHint(
          hints,
          seen,
          { kind: "threat_actor", label: name, prompt: `tell me about ${name}` },
          input.question
        );
      }
    }
  }

  return hints.sort((a, b) => KIND_PRIORITY[a.kind] - KIND_PRIORITY[b.kind]);
}

export function formatResearchPivotOffer(hints: ResearchPivotHint[]): string | undefined {
  const picks = hints.slice(0, 2);
  if (picks.length === 0) {
    return "Want me to dig into a related IOC, technique, or threat actor from this research?";
  }
  if (picks.length === 1) {
    const pick = picks[0]!;
    switch (pick.kind) {
      case "ioc":
        return `Want me to look up **${pick.label}** from what turned up here?`;
      case "technique":
        return `Want me to break down **${pick.label}** or how it shows up in this context?`;
      case "cve":
        return `Want me to pull more on **${pick.label}**?`;
      case "threat_actor":
        return `Want me to dig deeper on **${pick.label}**?`;
      case "malware":
        return `Want me to research **${pick.label}** further?`;
      case "source":
        return `Want me to pull more reporting from **${pick.label}** on this?`;
    }
  }

  const [first, second] = picks;
  return `Want me to look into **${first.label}** or **${second.label}** next?`;
}

export function alreadyOffersResearchPivot(content: string): boolean {
  const tail = content.trim().slice(-240).toLowerCase();
  return (
    (/\bwant me to\b/.test(tail) || /\bshould i\b/.test(tail) || /\bwould you like\b/.test(tail)) &&
    tail.includes("?")
  );
}

export function appendResearchPivotOffer(
  content: string,
  input: {
    claims?: AgentResearchClaim[];
    citations?: AgentWebCitation[];
    question: string;
    excludeIoc?: string;
  }
): string {
  if (alreadyOffersResearchPivot(content)) return content;
  const hints = extractResearchPivotHints(input);
  const offer = formatResearchPivotOffer(hints);
  return offer ? joinAgentSections(content, offer) : content;
}

export function buildResearchPivotHintsJson(input: {
  claims?: AgentResearchClaim[];
  citations?: AgentWebCitation[];
  question: string;
  excludeIoc?: string;
}): string {
  const hints = extractResearchPivotHints(input).slice(0, 4);
  return JSON.stringify(
    hints.map((hint) => ({ kind: hint.kind, label: hint.label })),
    null,
    2
  );
}
