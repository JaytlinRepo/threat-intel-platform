/**
 * Lookup analyst research — conversational threat-intel topics beyond the open IOC.
 * CVEs, actors, malware families, techniques, advisories — cited open-web research,
 * not enterprise inventory or autonomous attribution.
 */

import {
  isLookupActorFollowUpQuestion,
  isLookupArticleFollowUpQuestion,
  isLookupConversationFollowUpQuestion,
  resolveActorFromConversation,
  resolveResearchTopicFromConversation,
  shouldMentionOpenLookupIoc,
} from "./lookup-session-scope";
import { extractTechniqueIdFromQuestion } from "./technique-question";
import type { AgentLookupActiveSession } from "./lookup-research-context";
import type { AgentMessage } from "./types";
import { joinAgentSections } from "./reply-presentation";
import {
  buildTermDefinitionWebSearchQuery,
  isLookupTermDefinitionQuestion,
  resolveLookupTermDefinitionLabel,
} from "./term-definition-question";
import {
  formatThreatActorBriefSection,
  resolveThreatActorBrief,
} from "./threat-actor-briefs";

const CVE_ID_RE = /\bCVE-\d{4}-\d+\b/i;

function conversationTopicForQuestion(
  question: string,
  messages: AgentMessage[] = []
): { kind: "actor" | "cve"; label: string } | null {
  if (!isLookupConversationFollowUpQuestion(question)) return null;
  return resolveResearchTopicFromConversation(messages);
}

function conversationActorForQuestion(
  question: string,
  messages: AgentMessage[] = []
): string | null {
  const topic = conversationTopicForQuestion(question, messages);
  return topic?.kind === "actor" ? topic.label : null;
}

function isLookupWorkflowCommandLocal(question: string): boolean {
  const lower = question.trim().toLowerCase();
  return /^(reopen|refresh|compare|open)\b/.test(lower) || /^(go to|take me to)\b/.test(lower);
}

function isLookupCveQuestionLocal(question: string): boolean {
  const lower = question.toLowerCase();
  if (CVE_ID_RE.test(question)) return true;
  if (!/\b(cves?|vulnerabilit(?:y|ies)|kev|exploit|zero[- ]day|patch|cvss)\b/.test(lower)) {
    return false;
  }
  if (/\b(indicators?|iocs?)\b/.test(lower) && /\b(associated|related)\b/.test(lower)) {
    return false;
  }
  return true;
}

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

const IOC_TOPIC_RE =
  /^(?:\d{1,3}\.){3}\d{1,3}$|^[a-f0-9]{32,64}$|^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.[a-z]{2,}$/i;

const PLATFORM_META_TOPIC_RE =
  /\b(score|scoring|platform|permissions|how do i use|this lookup|this indicator|this ioc)\b/i;

/** Named topic from conversational openers — "tell me about Scattered Spider", not "tell me about this IP". */
export function extractConversationalResearchTopic(question: string): string | null {
  const trimmed = question.trim();
  const match = trimmed.match(
    /^(?:tell me about|what is|who is|what are|explain|describe|overview of|research)\s+(.+?)\??$/i
  );
  if (!match) return null;

  const topic = match[1].trim().replace(/\b(please|thanks)\b/gi, "").trim();
  if (!topic) return null;

  const lower = topic.toLowerCase();
  if (/\b(this|it|that|the indicator|this ioc|this ip|this domain|this hash|this url)\b/.test(lower)) {
    return null;
  }
  if (/^(indicator|ioc|ip|domain|hash|url|email|lookup)$/i.test(topic)) return null;
  if (IOC_TOPIC_RE.test(topic)) return null;
  if (PLATFORM_META_TOPIC_RE.test(lower)) return null;

  const words = topic.split(/\s+/).filter(Boolean);
  if (words.length < 1 || words.length > 6) return null;

  return topic;
}

export function isLookupConversationalThreatTopicQuestion(question: string): boolean {
  if (isLookupTermDefinitionQuestion(question)) return false;
  const topic = extractConversationalResearchTopic(question);
  if (!topic) return false;
  if (CVE_ID_RE.test(topic) || isLookupCveQuestionLocal(question)) return false;
  return true;
}

export function extractThreatActorLabel(
  question: string,
  conversationActor?: string | null
): string | null {
  if (conversationActor) return conversationActor;

  const conversational = extractConversationalResearchTopic(question);
  if (conversational) {
    const lower = conversational.toLowerCase();
    const known = KNOWN_ACTOR_PHRASES.find((phrase) => lower.includes(phrase));
    if (known) {
      return known
        .split(" ")
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ");
    }
    return conversational
      .split(" ")
      .map((word) => (/^[a-z0-9]+$/i.test(word) ? word.toUpperCase() : word))
      .join(" ");
  }

  const match = question.match(ACTOR_SLUG_RE);
  if (match) {
    return match[0]
      .split(" ")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  }

  const whoMatch = question.match(/\bwho is ([a-z0-9 .-]{3,40})\??$/i);
  if (whoMatch) return whoMatch[1].trim();
  const aboutMatch = question.match(/\b(?:about|on)\s+([a-z0-9 .-]{3,40})\??$/i);
  if (aboutMatch && /\b(actor|group|apt)\b/i.test(question)) return aboutMatch[1].trim();
  return null;
}

export function isLookupThreatActorQuestion(
  question: string,
  conversationActor?: string | null
): boolean {
  const lower = question.toLowerCase();
  if (conversationActor && isLookupConversationFollowUpQuestion(question)) {
    return true;
  }
  if (
    /\b(this|this one|it|the indicator|this ioc|behind this|for this|on this)\b/.test(lower) &&
    /\b(actor|attribution|apt|campaign|group|attributed)\b/.test(lower) &&
    !ACTOR_SLUG_RE.test(question)
  ) {
    return false;
  }
  if (ACTOR_SLUG_RE.test(question)) return true;
  if (isLookupConversationalThreatTopicQuestion(question)) return true;
  return (
    /\b(threat actors?|threat groups?|nation[- ]state actors?|state[- ]sponsored)\b/.test(lower) ||
    (/\b(who is|what is|tell me about|explain|describe|overview of)\b/.test(lower) &&
      /\b(actor|actors|group|groups|apt|campaign)\b/.test(lower))
  );
}

function shouldCoupleWebQueryToOpenIoc(question: string): boolean {
  if (extractConversationalResearchTopic(question)) return false;
  const lower = question.toLowerCase();
  return /\b(this|it|this ip|this domain|this indicator|associated|related|linked)\b/.test(lower);
}

export function isLookupMalwareTopicQuestion(question: string): boolean {
  const lower = question.toLowerCase();
  return (
    /\b(malware|ransomware|trojan|rat\b|stealer|loader|botnet|worm|rootkit|backdoor|cryptominer|infostealer)\b/.test(
      lower
    ) &&
    /\b(family|variant|campaign|sample|hash|what is|tell me about|explain)\b/.test(lower)
  );
}

export function isLookupTechniqueTopicQuestion(question: string): boolean {
  if (extractTechniqueIdFromQuestion(question)) return true;

  const lower = question.toLowerCase();
  return (
    /\b(mitre|att&ck|attack|tactic|technique|procedure|ttp)\b/i.test(question) &&
    /\b(what is|explain|tell me about|how does|describe)\b/.test(lower)
  );
}

export function isLookupAdvisoryTopicQuestion(question: string): boolean {
  const lower = question.toLowerCase();
  // Include common misspellings (advisaries / advisary) and CISA as an advisory issuer.
  return (
    (/\b(cisa|advis\w*|bulletin|patch tuesday|security alert|kev)\b/.test(lower) ||
      /\bknown exploited\b/.test(lower)) &&
    !isLookupCveQuestionLocal(question)
  );
}

/** Analyst-facing topic that does not require an open lookup IOC. */
export function isLookupStandaloneAnalystTopic(
  question: string,
  messages: AgentMessage[] = []
): boolean {
  if (isLookupWorkflowCommandLocal(question)) return false;
  const conversationTopic = conversationTopicForQuestion(question, messages);
  if (conversationTopic && isLookupConversationFollowUpQuestion(question)) return true;
  const conversationActor = conversationTopic?.kind === "actor" ? conversationTopic.label : null;
  return (
    isLookupTermDefinitionQuestion(question, messages) ||
    isLookupCveQuestionLocal(question) ||
    isLookupThreatActorQuestion(question, conversationActor) ||
    isLookupMalwareTopicQuestion(question) ||
    isLookupTechniqueTopicQuestion(question) ||
    isLookupAdvisoryTopicQuestion(question)
  );
}

function cleanQuestionForQuery(question: string): string {
  return question
    .replace(/\b(please|thanks|thank you|can you|could you|would you)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildLookupAnalystWebSearchQuery(
  question: string,
  session?: AgentLookupActiveSession,
  messages: AgentMessage[] = []
): string {
  const cleaned = cleanQuestionForQuery(question);
  const conversationTopic = conversationTopicForQuestion(question, messages);
  const conversationActor = conversationTopic?.kind === "actor" ? conversationTopic.label : null;

  if (isLookupArticleFollowUpQuestion(question) && conversationTopic) {
    const label = conversationTopic.label;
    return conversationTopic.kind === "cve"
      ? `${label} vulnerability advisory articles report`
      : `${label} threat actor campaign articles report`;
  }

  if (isLookupCveQuestionLocal(question)) {
    const cveId = question.match(CVE_ID_RE)?.[0]?.toUpperCase();
    if (cveId) return `${cveId} vulnerability advisory exploit`;
    if (session) {
      return `${session.normalizedValue} ${cleaned} CVE vulnerability exploit advisory`;
    }
    return `${cleaned} CVE vulnerability advisory`;
  }

  if (isLookupTermDefinitionQuestion(question, messages)) {
    const term = resolveLookupTermDefinitionLabel(question, messages);
    if (term) return buildTermDefinitionWebSearchQuery(term);
  }

  if (isLookupThreatActorQuestion(question, conversationActor)) {
    const actor = extractThreatActorLabel(question, conversationActor);
    const base = actor ? `${actor} threat actor campaign IOC report` : `${cleaned} threat actor intelligence`;
    return session && shouldCoupleWebQueryToOpenIoc(question)
      ? `${session.normalizedValue} ${base}`
      : base;
  }

  if (isLookupConversationalThreatTopicQuestion(question)) {
    const topic = extractConversationalResearchTopic(question)!;
    const base = `${topic} threat intelligence report`;
    return session && shouldCoupleWebQueryToOpenIoc(question)
      ? `${session.normalizedValue} ${base}`
      : base;
  }

  if (isLookupMalwareTopicQuestion(question)) {
    const base = `${cleaned} malware threat intelligence report`;
    return session && shouldCoupleWebQueryToOpenIoc(question)
      ? `${session.normalizedValue} ${base}`
      : base;
  }

  if (isLookupTechniqueTopicQuestion(question)) {
    return `${cleaned} MITRE ATT&CK threat intelligence`;
  }

  if (isLookupAdvisoryTopicQuestion(question)) {
    if (/\bcisa\b/i.test(cleaned)) {
      return "CISA cybersecurity advisories recent alerts KEV";
    }
    return `${cleaned} security advisory threat intelligence`;
  }

  if (session && shouldCoupleWebQueryToOpenIoc(question)) {
    return `${session.normalizedValue} ${cleaned} threat intelligence report`;
  }

  return `${cleaned} threat intelligence report`;
}

function openIocBridge(question: string, session?: AgentLookupActiveSession): string | undefined {
  if (!shouldMentionOpenLookupIoc(question, session)) return undefined;
  if (!session) return undefined;
  return `You also have **${session.normalizedValue}** open — want me to compare vendor context on that IOC with this research?`;
}

export function formatLookupStandaloneAnalystOpener(
  question: string,
  session?: AgentLookupActiveSession,
  messages: AgentMessage[] = []
): string {
  const conversationTopic = conversationTopicForQuestion(question, messages);
  const conversationActor = conversationTopic?.kind === "actor" ? conversationTopic.label : null;

  if (isLookupCveQuestionLocal(question)) {
    const cveId = question.match(CVE_ID_RE)?.[0]?.toUpperCase();
    return joinAgentSections(
      cveId
        ? `Researching **${cveId}** from public vulnerability sources.`
        : `Researching **CVE / vulnerability context** from public advisories.`,
      openIocBridge(question, session)
    );
  }

  if (isLookupArticleFollowUpQuestion(question) && conversationTopic) {
    return joinAgentSections(
      conversationTopic.kind === "cve"
        ? `Searching open sources for **articles and advisories** on **${conversationTopic.label}**.`
        : `Searching open sources for **articles and public reporting** on **${conversationTopic.label}**.`,
      openIocBridge(question, session)
    );
  }

  if (isLookupThreatActorQuestion(question, conversationActor)) {
    const actor = extractThreatActorLabel(question, conversationActor);
    return joinAgentSections(
      actor
        ? `Here's what I can pull together on **${actor}** from open threat reporting.`
        : `Researching **threat actor and campaign context** from public sources.`,
      openIocBridge(question, session)
    );
  }

  if (isLookupTermDefinitionQuestion(question, messages)) {
    const term = resolveLookupTermDefinitionLabel(question, messages);
    return joinAgentSections(
      term
        ? `Looking up what **${term}** means from public security sources.`
        : `Looking up what that term means from public security sources.`,
      openIocBridge(question, session)
    );
  }

  if (isLookupConversationalThreatTopicQuestion(question)) {
    const topic = extractConversationalResearchTopic(question)!;
    return joinAgentSections(
      `Researching **${topic}** from public threat-intelligence sources.`,
      openIocBridge(question, session)
    );
  }

  if (isLookupMalwareTopicQuestion(question)) {
    return joinAgentSections(
      `Researching **malware and sample context** from public reporting.`,
      openIocBridge(question, session)
    );
  }

  if (isLookupTechniqueTopicQuestion(question)) {
    return joinAgentSections(
      `Looking up **MITRE ATT&CK / technique context** from public references.`,
      openIocBridge(question, session)
    );
  }

  if (isLookupAdvisoryTopicQuestion(question)) {
    return joinAgentSections(
      `Searching **security advisories and alert context** on the open web.`,
      openIocBridge(question, session)
    );
  }

  return joinAgentSections(
    `Researching your **threat-intelligence question** from public sources.`,
    openIocBridge(question, session)
  );
}

export function formatLookupStandaloneAnalystReply(
  question: string,
  session?: AgentLookupActiveSession,
  messages: AgentMessage[] = []
): string {
  const conversationTopic = conversationTopicForQuestion(question, messages);
  const conversationActor = conversationTopic?.kind === "actor" ? conversationTopic.label : null;

  if (isLookupCveQuestionLocal(question)) {
    const cveId = question.match(CVE_ID_RE)?.[0]?.toUpperCase();
    return joinAgentSections(
      cveId
        ? `Researching **${cveId}** from public vulnerability sources.`
        : `Researching **CVE / vulnerability context** from public advisories.`,
      "I'll cite NVD, vendor bulletins, and KEV-style references — not exploitability in your estate without tenant links.",
      openIocBridge(question, session)
    );
  }

  if (isLookupArticleFollowUpQuestion(question) && conversationTopic) {
    return joinAgentSections(
      conversationTopic.kind === "cve"
        ? `Searching open sources for **articles and advisories** on **${conversationTopic.label}**.`
        : `Searching open sources for **articles and public reporting** on **${conversationTopic.label}**.`,
      "I'll cite primary reporting you can read and verify — not links invented from your lookup session.",
      openIocBridge(question, session)
    );
  }

  if (isLookupThreatActorQuestion(question, conversationActor)) {
    const actor = extractThreatActorLabel(question, conversationActor);
    const brief = actor ? resolveThreatActorBrief(actor) : null;
    return joinAgentSections(
      actor
        ? `Here's what I can pull together on **${actor}** from open threat reporting.`
        : `Researching **threat actor and campaign context** from public sources.`,
      brief ? formatThreatActorBriefSection(brief) : undefined,
      !brief
        ? "I summarize what's publicly reported and link primary sources — I won't invent attribution or tie this to your environment without evidence."
        : undefined,
      openIocBridge(question, session)
    );
  }

  if (isLookupTermDefinitionQuestion(question, messages)) {
    const term = resolveLookupTermDefinitionLabel(question, messages);
    return joinAgentSections(
      term
        ? `Looking up what **${term}** means from public security sources.`
        : `Looking up what that term means from public security sources.`,
      "I'll only state what the cited sources actually say — not unsourced textbook definitions.",
      openIocBridge(question, session)
    );
  }

  if (isLookupConversationalThreatTopicQuestion(question)) {
    const topic = extractConversationalResearchTopic(question)!;
    return joinAgentSections(
      `Researching **${topic}** from public threat-intelligence sources.`,
      "I'll cite primary reporting you can read and verify — not autonomous conclusions.",
      openIocBridge(question, session)
    );
  }

  if (isLookupMalwareTopicQuestion(question)) {
    return joinAgentSections(
      `Researching **malware and sample context** from public reporting.`,
      "Family names, campaigns, and IOC write-ups vary by source — verify before detection or blocking decisions.",
      openIocBridge(question, session)
    );
  }

  if (isLookupTechniqueTopicQuestion(question)) {
    return joinAgentSections(
      `Looking up **MITRE ATT&CK / technique context** from public references.`,
      "Technique IDs and procedure examples are reference material — map them to your own detections separately.",
      openIocBridge(question, session)
    );
  }

  if (isLookupAdvisoryTopicQuestion(question)) {
    return joinAgentSections(
      `Searching **security advisories and alert context** on the open web.`,
      "Treat vendor and government advisories as citations to read — not autonomous patch or block recommendations.",
      openIocBridge(question, session)
    );
  }

  return joinAgentSections(
    `Researching your **threat-intelligence question** from public sources.`,
    openIocBridge(question, session)
  );
}

export function assembleLookupStandaloneAnalystWebReply(
  question: string,
  session?: AgentLookupActiveSession,
  messages: AgentMessage[] = []
): string {
  return joinAgentSections(
    formatLookupStandaloneAnalystReply(question, session, messages),
    "**From the open web**"
  );
}
