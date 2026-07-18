/**
 * Lookup agent contract — research assistance on IOCs the user has looked up,
 * not enterprise-wide environmental queries (workbench, last N days, cases).
 */

import { isLookupAssociationQuestion } from "./lookup-indicator-analysis";
import type { AgentAbility } from "./ability-rubric";

export const LOOKUP_CHAT_STARTER_PROMPTS = [
  "what can you help with?",
  "refresh enrichment on this lookup",
  "what does this score mean?",
] as const;

export const LOOKUP_ABILITIES_CAN: AgentAbility[] = [
  {
    id: "describe_lookup",
    kind: "can",
    label: "Explain your active lookup",
    detail: "Summarize the IOC on screen — score, vendor claims, and evidence from this session.",
  },
  {
    id: "refresh_lookup",
    kind: "can",
    domain: "enrichment",
    label: "Refresh a lookup",
    detail: "Re-query configured vendors for an IOC you already researched.",
  },
  {
    id: "history_pivot",
    kind: "can",
    domain: "research",
    label: "Pivot across your history",
    detail: "Reopen prior lookups or compare two IOCs from your research history.",
  },
  {
    id: "bulk_collection",
    kind: "can",
    domain: "research",
    label: "Build a bulk collection",
    detail:
      "Look up several IOCs at once — give me the list and they're saved together under **Collections**. Bulk needs a Pro or Max plan.",
  },
  {
    id: "lookup_help",
    kind: "can",
    domain: "navigation",
    label: "Explain Lookup workflows",
    detail: "Scoring on a lookup session, enrichment sources, briefs, and exports.",
  },
  {
    id: "lookup_account_nav",
    kind: "can",
    domain: "navigation",
    label: "Pull up account settings",
    detail:
      "Take you straight to the right page — change your password, plan & usage, billing, notifications, privacy, or support.",
  },
  {
    id: "lookup_associated_iocs",
    kind: "can",
    domain: "research",
    label: "Associated IOC lookup",
    detail:
      'On "are there related indicators?" I run **associated_ioc_lookup** — passive-DNS peers from vendor enrichment, plus cited public reporting.',
  },
  {
    id: "lookup_web_search",
    kind: "can",
    domain: "research",
    label: "Web search (cited)",
    detail: "Pull external advisory/CVE snippets with URLs to supplement your lookup session.",
  },
];

export const LOOKUP_ABILITIES_CANNOT: AgentAbility[] = [
  {
    id: "no_tenant_inventory",
    kind: "cannot",
    label: "No enterprise inventory",
    detail:
      "Lookup doesn't see workbench-wide \"all indicators\" or time-windowed case queues — but you can research CVEs, actors, malware, and other analyst topics conversationally.",
  },
  {
    id: "no_autonomous_verdict",
    kind: "cannot",
    label: "No autonomous verdicts",
    detail: "I won't declare something malicious/benign — use the score chip and evidence on the lookup.",
  },
  {
    id: "no_live_web",
    kind: "cannot",
    label: "No autonomous web conclusions",
    detail: "Web search returns cited snippets only — not verdicts or narrative assessments.",
  },
  {
    id: "no_invented_iocs",
    kind: "cannot",
    label: "No invented findings",
    detail: "I won't fabricate IOCs, actors, or links that aren't in your lookup session or history.",
  },
];

export const LOOKUP_RESEARCH_ASSIST: AgentAbility[] = [
  {
    id: "lookup_reopen",
    kind: "research",
    label: "Reopen prior research",
    detail: 'Try "reopen evil.example.com" from your history.',
  },
  {
    id: "lookup_compare",
    kind: "research",
    label: "Compare two lookups",
    detail: 'Say "compare 203.0.113.10 and evil.example.com" (both must be in your history).',
  },
  {
    id: "lookup_bulk_collection",
    kind: "research",
    label: "Build a collection",
    detail:
      'Say "create a collection with 1.1.1.1, evil.example.com, <hash>" to look them up together.',
  },
  {
    id: "lookup_analyst_topics",
    kind: "research",
    label: "General analyst research",
    detail: 'Try "tell me about APT29", "what is CVE-2024-1234", or "explain T1566 phishing".',
  },
  {
    id: "lookup_web_search_hint",
    kind: "research",
    label: "Search advisories",
    detail: 'Try "search the web for CVE-2024-1234 advisory".',
  },
  {
    id: "lookup_refresh",
    kind: "research",
    domain: "enrichment",
    label: "Refresh vendors",
    detail: 'Ask "refresh enrichment" on the IOC you have open.',
  },
];

// "all/every indicators", "any indicators" — a whole-set request over inventory
// nouns. Adjacency matters: "any indicators" is inventory, but "any documents …
// related to this indicator" is not.
const LOOKUP_INVENTORY =
  /\b(all|every)\s+(indicator|indicators|domain|domains|ip|ips|case|cases)\b/i;

const LOOKUP_ANY_INVENTORY =
  /\bany\s+(indicator|indicators|domain|domains|ip|ips|case|cases)\b/i;

const LOOKUP_ENTERPRISE_SURFACE =
  /\b(workbench|dashboard|patterns this week|triage|disposition|threat actor record|intelligence tab|submit indicator|create case)\b/i;

// An inventory noun refers to records the user holds — the thing Lookup does NOT
// have (it only has IOCs you researched).
const LOOKUP_INVENTORY_NOUN =
  /\b(indicator|indicators|ioc|iocs|domain|domains|ip|ips|hash|hashes|case|cases|detection|detections|alert|alerts)\b/i;

// First-person / "show me" framing — the user is asking about *their* environment.
const LOOKUP_OWNERSHIP =
  /\b(my|our|mine|we|we've|weve)\b|\bshow me\b|\bdo i have\b|\bi\s+(have|got|own|logged)\b/i;

// A scoping filter — time window or severity band. On its own, with no inventory
// noun or ownership cue, a time window is just a general threat-landscape question
// ("what campaigns were active in the last 30 days?") and must be researched, not
// refused.
const LOOKUP_TIME_OR_SEVERITY =
  /\b(last|past)\s+\d+\s*(day|days|hour|hours|week|weeks|month|months)\b|\b(24\s*h|7\s*d|30\s*d)\b|\b(high severity|critical|elevated)\b/i;

export function isLookupEnvironmentQuestion(question: string): boolean {
  if (isLookupAssociationQuestion(question)) {
    return false;
  }

  const lower = question.toLowerCase();

  if (
    LOOKUP_ANY_INVENTORY.test(lower) &&
    /\b(this|this one|associated|related|linked|with it|to it|to this)\b/.test(lower)
  ) {
    return false;
  }

  const namesInventory = LOOKUP_INVENTORY_NOUN.test(lower);
  const ownsScope = LOOKUP_OWNERSHIP.test(lower);
  const hasFilter = LOOKUP_TIME_OR_SEVERITY.test(lower);

  return (
    LOOKUP_INVENTORY.test(lower) ||
    LOOKUP_ANY_INVENTORY.test(lower) ||
    LOOKUP_ENTERPRISE_SURFACE.test(lower) ||
    (ownsScope && (namesInventory || hasFilter)) ||
    (namesInventory && hasFilter) ||
    /\bshow me indicators\b/.test(lower)
  );
}

export function lookupEnvironmentRedirect(): string {
  return (
    "Lookup only includes **IOCs you've researched** — not your enterprise workbench or time-windowed inventory.\n\n" +
    "Use the **search bar** to look up a new indicator, or ask me to **reopen** something from your history or **refresh enrichment** on what's open."
  );
}

/** "How do I make a collection?" / "what's a bulk lookup?" — not tied to specific IOCs. */
export function isBulkCollectionHelpQuestion(question: string): boolean {
  const lower = question.toLowerCase();
  const mentionsBulk = /\b(bulk|collection|batch)\b/.test(lower);
  if (!mentionsBulk) return false;
  return /\b(how|what|can you|create|make|build|start|set up|add|save)\b/.test(lower);
}

export function bulkCollectionHelpReply(): string {
  return [
    "A **collection** is a set of indicators you look up together — handy for a batch of IOCs from one incident or report.",
    "",
    "**Two ways to make one:**",
    "• Paste the indicators **separated by commas** in the search bar (e.g. `1.1.1.1, evil.example.com, <hash>`) — that runs them as a bulk lookup and saves the set under **Collections**.",
    '• Or just give me the list here — say "create a collection with 1.1.1.1, evil.example.com, <hash>" and I\'ll build it.',
    "",
    "Bulk lookups need a **Pro or Max** plan. Once built, the collection is saved in the left sidebar under **Collections** to reopen anytime.",
  ].join("\n");
}

export function formatLookupAbilitiesReply(): string {
  const canLines = LOOKUP_ABILITIES_CAN.map((entry) => `• **${entry.label}** — ${entry.detail}`);
  const researchLines = LOOKUP_RESEARCH_ASSIST.map((entry) => `• ${entry.detail}`);

  return [
    "I'm your **Lookup research assistant** — ask about IOCs on screen, threat actors, CVEs, malware families, techniques, or your lookup history.",
    "",
    "**I can help you:**",
    ...canLines,
    "",
    "**Try asking:**",
    ...researchLines,
    "",
    "I'll use vendor enrichment on this session and **search external sources** when it helps — always as citations for you to verify.",
  ].join("\n");
}
