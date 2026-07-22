/**
 * When Lookup chat should stay on the open IOC vs. general analyst research.
 */

import { isLookupTermDefinitionFollowUp } from "./term-definition-question";
import { referencesDeicticIndicator } from "./session-memory";
import type { AgentLookupActiveSession } from "./lookup-research-context";
import type { AgentMessage } from "./types";

const CVE_ID_RE = /\bCVE-\d{4}-\d+\b/i;

const ACTOR_SLUG_RE =
  /\b(apt\d+|fin\d+|lazarus|apt29|apt28|apt41|sandworm|volt typhoon|midnight blizzard|cozy bear|fancy bear|nobelium|turla|kimsuky|mustang panda|scattered spider|scatter swarm|unc5537|unc3944|lapsus|cl0p|lockbit|blackcat|alphv|akira|royal ransomware|play ransomware)\b/i;

const KNOWN_ACTOR_PHRASES = [
  "scattered spider",
  "scatter swarm",
  "midnight blizzard",
  "cozy bear",
  "fancy bear",
  "volt typhoon",
  "mustang panda",
  "lapsus",
  "cl0p",
  "blackcat",
  "alphv",
];

const ACTOR_FOLLOW_UP_RE =
  /\b(they|their|them)\b.*\b(alias|aliases|aka|also known|other names?|called|go by)\b/i;

const ARTICLE_FOLLOW_UP_RE =
  /\b(any|some|other|more|related)?\s*(article|articles|document|documents|blog|blogs|write[- ]?ups?|news|reporting|coverage|publications?)\b/i;

export function isLookupArticleFollowUpQuestion(question: string): boolean {
  const lower = question.trim().toLowerCase();
  return (
    ARTICLE_FOLLOW_UP_RE.test(question) ||
    /\brelated articles?\b/i.test(lower) ||
    /\bany articles?\b/i.test(lower) ||
    /\bmore (reporting|coverage|articles?|write[- ]?ups?)\b/i.test(lower) ||
    /\bwhat (articles?|reporting|coverage|write[- ]?ups?)\b/i.test(lower) ||
    /\b(find|show|search for).*(articles?|reporting|coverage)\b/i.test(lower)
  );
}

export function isLookupConversationFollowUpQuestion(question: string): boolean {
  return (
    isLookupActorFollowUpQuestion(question) ||
    isLookupArticleFollowUpQuestion(question) ||
    isLookupTermDefinitionFollowUp(question)
  );
}

export function isLookupActorFollowUpQuestion(question: string): boolean {
  const lower = question.toLowerCase();
  return (
    ACTOR_FOLLOW_UP_RE.test(question) ||
    /\bdo they go by\b/i.test(lower) ||
    /\b(any|other) alias/i.test(lower) ||
    /\bwhat else (are|is) (they|it) called\b/i.test(lower)
  );
}

export function resolveCveFromConversation(messages: AgentMessage[]): string | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const text = messages[index].content?.trim();
    if (!text) continue;
    const match = text.match(CVE_ID_RE);
    if (match) return match[0].toUpperCase();
  }
  return null;
}

export function resolveResearchTopicFromConversation(
  messages: AgentMessage[]
): { kind: "actor" | "cve"; label: string } | null {
  const actor = resolveActorFromConversation(messages);
  if (actor) return { kind: "actor", label: actor };
  const cve = resolveCveFromConversation(messages);
  if (cve) return { kind: "cve", label: cve };
  return null;
}

function isGeneralAnalystTopicQuestion(question: string): boolean {
  const lower = question.toLowerCase();
  if (CVE_ID_RE.test(question)) return true;
  if (ACTOR_SLUG_RE.test(question)) return true;
  if (
    /^(?:tell me about|what is|who is|explain|describe|overview of|research)\s+/i.test(
      question.trim()
    ) &&
    !/\b(this|it|the indicator|this ioc|this ip|this domain)\b/i.test(lower)
  ) {
    return true;
  }
  if (/\b(mitre|att&ck|attack)\b/i.test(question) && /\b(what is|explain|tell me about)\b/i.test(lower)) {
    return true;
  }
  return false;
}

function isLookupIndicatorInquiry(question: string): boolean {
  const lower = question.toLowerCase();
  // A bare deictic explain/assess request points at the ACTIVE lookup — e.g.
  // "explain this to me", "break this down", "summarize it", "what is this",
  // "walk me through it". With an active session these refer to the looked-up
  // indicator, so the agent should explain its verdict + enrichment, not run a
  // generic web search.
  const explainVerb =
    /\b(explain|describe|summari[sz]e|analy[sz]e|unpack|assess|walk me through|tell me about)\b/.test(
      lower
    );
  const deictic = /\b(this|it|that)\b/.test(lower);
  return (
    /\btell me about (this )?(indicator|ioc|ip|domain|hash|lookup|email|url)\b/.test(lower) ||
    /\b(explain|analyze|analyse|summarize|summarise|break down) (this )?(indicator|ioc|lookup|ip|domain|hash)\b/.test(
      lower
    ) ||
    /\bwhat do you know about (this|it|the indicator|this ioc)\b/.test(lower) ||
    /\bwhat is (this|it|that)\b/.test(lower) ||
    /\bbreak (this|it|that) down\b/.test(lower) ||
    (explainVerb && deictic)
  );
}

export function resolveActorFromConversation(messages: AgentMessage[]): string | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    const text = message.content?.trim();
    if (!text) continue;

    const slug = text.match(ACTOR_SLUG_RE);
    if (slug) {
      return slug[0]
        .split(" ")
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ");
    }

    const lower = text.toLowerCase();
    const known = KNOWN_ACTOR_PHRASES.find((phrase) => lower.includes(phrase));
    if (known) {
      return known
        .split(" ")
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ");
    }
  }
  return null;
}

/**
 * Bare affirmatives — the user accepting the assistant's just-offered pivot
 * ("yes", "go ahead", "do it"). Matched as WHOLE phrases so anything carrying
 * its own content ("yes but what about 1.2.3.4") keeps routing on its own terms.
 */
const AFFIRMATIVE_PHRASES = new Set([
  "yes",
  "yep",
  "yeah",
  "yup",
  "ya",
  "sure",
  "sure thing",
  "ok",
  "okay",
  "k",
  "please",
  "please do",
  "please do it",
  "yes please",
  "yes please do",
  "do it",
  "do that",
  "do it please",
  "go ahead",
  "go ahead please",
  "go for it",
  "sounds good",
  "that works",
  "absolutely",
  "definitely",
  "yes do it",
  "yes go ahead",
  "for sure",
  "why not",
  "lets do it",
  "let's do it",
]);

export function isBareAffirmative(question: string): boolean {
  const normalized = question
    .trim()
    .toLowerCase()
    .replace(/[^a-z' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return AFFIRMATIVE_PHRASES.has(normalized);
}

const TECHNIQUE_ENTITY_RE = /^T\d{4}(?:\.\d+)?$/i;
const IP_ENTITY_RE = /^(?:\d{1,3}\.){3}\d{1,3}$/;
const DOMAIN_ENTITY_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i;
const HASH_ENTITY_RE = /^[a-f0-9]{32,64}$/i;
const PIVOT_OFFER_TRIGGER_RE = /\b(want me to|should i|would you like(?: me to)?)\b/gi;

type PivotEntityKind = "cve" | "technique" | "ioc" | "actor";

function classifyPivotEntity(entity: string): PivotEntityKind | null {
  if (CVE_ID_RE.test(entity)) return "cve";
  if (TECHNIQUE_ENTITY_RE.test(entity)) return "technique";
  if (IP_ENTITY_RE.test(entity) || DOMAIN_ENTITY_RE.test(entity) || HASH_ENTITY_RE.test(entity)) {
    return "ioc";
  }
  if (ACTOR_SLUG_RE.test(entity)) return "actor";
  return null;
}

/** The tail of an assistant message containing its final research-pivot offer. */
function extractPivotOfferSentence(content: string): string | null {
  const matches = [...content.matchAll(PIVOT_OFFER_TRIGGER_RE)];
  if (matches.length === 0) return null;
  const last = matches[matches.length - 1];
  const tail = content.slice(last.index ?? 0);
  return tail.includes("?") ? tail : null;
}

function entityToQuestion(kind: PivotEntityKind, label: string): string {
  switch (kind) {
    case "cve":
      return `what is ${label.toUpperCase()}`;
    case "technique":
      return `explain ${label.toUpperCase()}`;
    case "ioc":
      return `look up ${label}`;
    case "actor":
      return `tell me about ${label}`;
  }
}

/**
 * The distinct strongly-typed entities (IOC / CVE / technique / actor) an
 * assistant pivot offer proposes. Action-bolded offers ("**refresh enrichment**")
 * and generic "a related IOC or technique?" prompts yield none, so we never
 * fabricate a topic from them.
 */
function pivotOfferEntities(offer: string): Array<{ kind: PivotEntityKind; label: string }> {
  const entities: Array<{ kind: PivotEntityKind; label: string }> = [];
  const seen = new Set<string>();
  for (const match of offer.matchAll(/\*\*([^*]+)\*\*/g)) {
    const label = match[1]?.trim();
    if (!label) continue;
    const kind = classifyPivotEntity(label);
    if (!kind) continue;
    const key = `${kind}:${label.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    entities.push({ kind, label });
  }
  return entities;
}

function joinWithOr(labels: string[]): string {
  if (labels.length <= 1) return labels[0] ?? "";
  if (labels.length === 2) return `${labels[0]} or ${labels[1]}`;
  return `${labels.slice(0, -1).join(", ")}, or ${labels[labels.length - 1]}`;
}

/**
 * How to act on a bare affirmative ("yes") given the assistant's prior offer:
 * - `act`  — the offer named exactly one concrete entity; run that action.
 * - `clarify` — the offer named two+ distinct entities, so "yes" is ambiguous;
 *   ask which one before acting rather than silently guessing the first.
 */
export type AffirmativeFollowUp =
  | { kind: "act"; question: string }
  | { kind: "clarify"; prompt: string };

/**
 * When the user's turn is a bare affirmative, resolve it against the immediately
 * preceding assistant message. A single-entity offer resolves to the effective
 * question ("look up arosscloud.com"); a multi-entity offer returns a short
 * clarifying ask; anything else returns null (leave "yes" to normal handling).
 */
export function resolveAffirmativeFollowUp(messages: AgentMessage[]): AffirmativeFollowUp | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.role !== "assistant") continue;
    const content = message.content?.trim();
    if (!content) continue;
    const offer = extractPivotOfferSentence(content);
    if (!offer) return null;
    const entities = pivotOfferEntities(offer);
    if (entities.length === 0) return null;
    if (entities.length === 1) {
      return { kind: "act", question: entityToQuestion(entities[0].kind, entities[0].label) };
    }
    const labels = entities.slice(0, 3).map((entity) => `**${entity.label}**`);
    return {
      kind: "clarify",
      prompt: `Happy to — want me to start with ${joinWithOr(labels)}? Tell me which and I'll dig in.`,
    };
  }
  return null;
}

export function isLookupSessionScopedQuestion(
  question: string,
  session?: AgentLookupActiveSession
): boolean {
  if (!session) return false;
  // Deictic indicator asks ("what is this", "explain it") win over term-definition
  // follow-up heuristics that also match a leading "what is …".
  if (isLookupIndicatorInquiry(question)) return true;
  if (isLookupConversationFollowUpQuestion(question)) return false;

  if (isGeneralAnalystTopicQuestion(question)) {
    const lower = question.toLowerCase();
    if (lower.includes(session.normalizedValue.toLowerCase())) return true;
    if (referencesDeicticIndicator(question)) return true;
    return false;
  }

  const lower = question.toLowerCase();
  if (lower.includes(session.normalizedValue.toLowerCase())) return true;
  if (referencesDeicticIndicator(question)) return true;

  if (
    /\b(this|it|this ip|this domain|this indicator|this ioc|behind this|for this|on this)\b/.test(
      lower
    ) &&
    /\b(actor|attribution|campaign|group|malicious|score|verdict|enrich|refresh|block|associated|related|linked)\b/.test(
      lower
    )
  ) {
    return true;
  }

  if (/\bwhat does (this |the )?score mean\b/.test(lower)) return true;
  if (/\b(is (this |it )?(malicious|bad|dangerous))\b/.test(lower)) return true;

  return false;
}

export function shouldMentionOpenLookupIoc(
  question: string,
  session?: AgentLookupActiveSession
): boolean {
  return isLookupSessionScopedQuestion(question, session);
}
