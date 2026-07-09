/**
 * Analyst questions about what a security term means — especially jargon surfaced
 * in a prior agent reply.
 */

import { extractTechniqueIdFromQuestion } from "./technique-question";
import type { AgentMessage } from "./types";

const CVE_ID_RE = /\bCVE-\d{4}-\d+\b/i;

const ACTOR_SLUG_RE =
  /\b(apt\d+|fin\d+|lazarus|apt29|apt28|apt41|sandworm|volt typhoon|midnight blizzard|cozy bear|fancy bear|nobelium|turla|kimsuky|mustang panda|scattered spider|scatter swarm|unc5537|unc3944|lapsus|cl0p|lockbit|blackcat|alphv|akira|royal ransomware|play ransomware)\b/i;

const DEFINITION_OPENER_RE =
  /^(?:what is|what are|what does|define|explain(?: what)?)\b/i;

const DEICTIC_DEFINITION_RE =
  /^(?:what (?:is|does) (?:that|this|it)(?: mean)?|what does that mean|define that|explain that)\??$/i;

function normalizeTerm(term: string): string {
  return term
    .replace(/\*\*/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[?.!]+$/, "")
    .trim();
}

function isBlockedDefinitionTerm(term: string): boolean {
  const lower = term.toLowerCase();
  if (!term || term.length < 3) return true;
  if (CVE_ID_RE.test(term)) return true;
  if (extractTechniqueIdFromQuestion(term)) return true;
  if (ACTOR_SLUG_RE.test(term)) return true;
  if (/\b(this|that|it|the indicator|this ioc|this ip|this domain|this hash)\b/.test(lower)) {
    return true;
  }
  return false;
}

export function extractTermFromDefinitionQuestion(question: string): string | null {
  const trimmed = question.trim();
  const patterns = [
    /^what is (?:an? |the )?(.+?)\??$/i,
    /^what are (?:the )?(.+?)\??$/i,
    /^what does (?:an? |the )?(.+?) mean\??$/i,
    /^define (?:an? |the )?(.+?)\??$/i,
    /^explain what (?:an? |the )?(.+?) (?:is|means)\??$/i,
    /^explain (?:an? |the )?(.+?)\??$/i,
  ];

  for (const pattern of patterns) {
    const match = trimmed.match(pattern);
    const term = match?.[1] ? normalizeTerm(match[1]) : null;
    if (term && !isBlockedDefinitionTerm(term)) return term;
  }

  return null;
}

export function isLookupTermDefinitionFollowUp(question: string): boolean {
  return DEICTIC_DEFINITION_RE.test(question.trim());
}

function extractCandidateTermsFromText(text: string): string[] {
  const candidates: string[] = [];

  for (const match of text.matchAll(/`([^`]{3,60})`/g)) {
    candidates.push(normalizeTerm(match[1]!));
  }

  for (const match of text.matchAll(/\*\*([^*]{3,60})\*\*/g)) {
    candidates.push(normalizeTerm(match[1]!));
  }

  for (const match of text.matchAll(
    /\b([a-z][a-z0-9-]*(?: [a-z][a-z0-9-]*){1,4})\b/gi
  )) {
    const phrase = normalizeTerm(match[1]!);
    if (/\b(token|session|credential|federation|lateral|persistence|exfiltration|phishing|ransomware|malware|backdoor|implant|payload|beacon|infrastructure|attestation|enclave|tenant|identity)\b/i.test(phrase)) {
      candidates.push(phrase);
    }
  }

  return candidates;
}

export function resolveTermFromConversation(messages: AgentMessage[]): string | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.role !== "assistant") continue;
    const text = message.content?.trim();
    if (!text) continue;

    for (const candidate of extractCandidateTermsFromText(text)) {
      if (!isBlockedDefinitionTerm(candidate)) return candidate;
    }
  }

  return null;
}

export function isLookupTermDefinitionQuestion(
  question: string,
  messages: AgentMessage[] = []
): boolean {
  if (isLookupTermDefinitionFollowUp(question)) {
    return resolveTermFromConversation(messages) !== null;
  }

  if (!DEFINITION_OPENER_RE.test(question.trim())) return false;
  return extractTermFromDefinitionQuestion(question) !== null;
}

export function resolveLookupTermDefinitionLabel(
  question: string,
  messages: AgentMessage[] = []
): string | null {
  const explicit = extractTermFromDefinitionQuestion(question);
  if (explicit) return explicit;
  if (isLookupTermDefinitionFollowUp(question)) {
    return resolveTermFromConversation(messages);
  }
  return null;
}

export function buildTermDefinitionWebSearchQuery(term: string): string {
  const cleaned = normalizeTerm(term);
  return `${cleaned} cybersecurity definition meaning`;
}
