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
