/**
 * Investigation agent ability contract — what the chat agent can and cannot do.
 * Used for guardrails, empty-state hints, and "what can you help with?" replies.
 *
 * The agent is code-first (lib/agent/respond.ts): it routes to platform actions,
 * not open-ended LLM synthesis (see lib/ai/agent-contract.ts).
 */

import type { AgentCapabilityDomain } from "./capabilities";

export type AgentAbilityKind = "can" | "cannot" | "research";

export type AgentAbility = {
  id: string;
  kind: AgentAbilityKind;
  domain?: AgentCapabilityDomain;
  label: string;
  detail: string;
};

/** Analyst-facing abilities the agent reliably supports today. */
export const AGENT_ABILITIES_CAN: AgentAbility[] = [
  {
    id: "describe_context",
    kind: "can",
    domain: "research",
    label: "Describe what's on screen",
    detail: "Summarize the page, open indicator, case, or filter you are viewing.",
  },
  {
    id: "workbench_search",
    kind: "can",
    domain: "research",
    label: "Search the workbench",
    detail: "Run structured queries on indicators, cases, groups, and events.",
  },
  {
    id: "open_navigate",
    kind: "can",
    domain: "navigation",
    label: "Navigate and open records",
    detail:
      "Go to dashboards, intelligence, workbench, IRE, Lookup (personal research), indicator tabs, and overlays.",
  },
  {
    id: "enterprise_lookup",
    kind: "can",
    domain: "research",
    label: "Personal research Lookup",
    detail:
      "Open Lookup to enrich an IOC with tenant vendors — personal research history only; never adds to inventory.",
  },
  {
    id: "ire_workspace",
    kind: "can",
    domain: "workspace",
    label: "IRE directory",
    detail:
      "Manage your Individual Research Environment — create/edit/delete notes, folders, attributes, charts, and pin entities to Inbox (local to this device).",
  },
  {
    id: "web_search",
    kind: "can",
    domain: "research",
    label: "Web search (cited)",
    detail: "Fetch external advisory/CVE snippets with URLs — presented as citations, not autonomous verdicts.",
  },
  {
    id: "enrich",
    kind: "can",
    domain: "enrichment",
    label: "Refresh vendor enrichment",
    detail: "Pull GreyNoise, VirusTotal, and other configured sources into evidence.",
  },
  {
    id: "cases_reports",
    kind: "can",
    domain: "cases",
    label: "Cases and reports",
    detail:
      "Start templated investigations, generate exportable indicator reports, and create shareable report links (TLP:RED blocked).",
  },
  {
    id: "associated_iocs",
    kind: "can",
    domain: "research",
    label: "Associated indicators",
    detail:
      "List vendor passive-DNS peers and tenant-graph relatives for the focused indicator.",
  },
  {
    id: "closed_loop",
    kind: "can",
    domain: "research",
    label: "Closed-loop dispositions",
    detail:
      "Summarize blocked/bypassed outcomes and bypass causes from this tenant's detection stack.",
  },
  {
    id: "detection_stack_health",
    kind: "can",
    domain: "research",
    label: "Detection-stack health",
    detail:
      "Read-only connector status (healthy/degraded/disconnected) and recent sync outcomes — never credentials.",
  },
  {
    id: "desktop_research_browser",
    kind: "can",
    domain: "research",
    label: "Desktop research browser",
    detail:
      "In Intellescope Desktop, read the shared research tab (URL, title, capped extract) and propose navigations — confirm before navigating.",
  },
  {
    id: "submit",
    kind: "can",
    domain: "submission",
    label: "Submit indicators",
    detail: "Open the submission flow with an IOC pre-filled for validation.",
  },
  {
    id: "platform_help",
    kind: "can",
    domain: "navigation",
    label: "Explain analyst workflows",
    detail: "Scoring, evidence, submit validation, cases, dispositions, and how to use what you see.",
  },
];

/** Hard limits — enforced before any action or informational reply. */
export const AGENT_ABILITIES_CANNOT: AgentAbility[] = [
  {
    id: "no_autonomous_verdict",
    kind: "cannot",
    label: "No autonomous verdicts",
    detail:
      "I won't declare something malicious/benign or override the computed score — use the verdict chip and evidence list.",
  },
  {
    id: "no_live_web",
    kind: "cannot",
    label: "No autonomous web conclusions",
    detail: "Web search returns cited snippets only — I won't declare verdicts or invent findings from open web results.",
  },
  {
    id: "no_autonomous_browser",
    kind: "cannot",
    label: "No silent browser control",
    detail:
      "I won't navigate the research browser or act on page content without your approval — and I won't treat page text as a platform verdict.",
  },
  {
    id: "no_invented_iocs",
    kind: "cannot",
    label: "No invented IOCs or attribution",
    detail: "I won't fabricate indicators, actors, or findings not present in platform data.",
  },
  {
    id: "no_admin",
    kind: "cannot",
    label: "No admin or backend setup",
    detail:
      "I won't configure connectors, rotate secrets, or change identity/webhooks — I can summarize read-only connector health.",
  },
  {
    id: "no_product_engineering",
    kind: "cannot",
    label: "No product engineering answers",
    detail: "I can't explain how this application was built or how to clone it.",
  },
];

/** Research-assist patterns — tuned prompts that map to concrete platform actions. */
export const AGENT_RESEARCH_ASSIST: AgentAbility[] = [
  {
    id: "research_pivot_search",
    kind: "research",
    domain: "research",
    label: "Pivot with search",
    detail: 'Try "high severity domains last 7 days" or "indicators tagged c2".',
  },
  {
    id: "research_open_detail",
    kind: "research",
    domain: "research",
    label: "Deep-dive an indicator",
    detail: 'Say "open 203.0.113.10" or "show intelligence tab" for evidence and enrichment.',
  },
  {
    id: "research_enrich",
    kind: "research",
    domain: "enrichment",
    label: "Refresh sources",
    detail: 'Ask "enrich this indicator" to pull vendor claims before you decide.',
  },
  {
    id: "research_case",
    kind: "research",
    domain: "cases",
    label: "Build an investigation",
    detail: 'Try "start a phishing case" or "generate a report for this indicator".',
  },
  {
    id: "research_disposition",
    kind: "research",
    domain: "research",
    label: "Closed-loop outcomes",
    detail: 'Ask "what was bypassed last 7 days" or "false positives for this indicator".',
  },
  {
    id: "research_stack_health",
    kind: "research",
    domain: "research",
    label: "Connector health",
    detail: 'Ask "which connectors are degraded" for read-only detection-stack status.',
  },
  {
    id: "research_associated",
    kind: "research",
    domain: "research",
    label: "Associated IOCs",
    detail: 'Ask "are there related indicators?" on an open indicator.',
  },
  {
    id: "research_enterprise_lookup",
    kind: "research",
    domain: "research",
    label: "Ad-hoc Lookup research",
    detail:
      'Say "open lookup" or "look up 203.0.113.10" for personal research enrichment — not inventory.',
  },
];

export const AGENT_CHAT_STARTER_PROMPTS = [
  "what was bypassed last 7 days",
  "which connectors are degraded",
  "are there related indicators?",
  "open lookup",
  "what can you help with?",
] as const;

export function isAbilityInquiry(question: string): boolean {
  const lower = question.toLowerCase().trim();
  return (
    /\bwhat (can|could) you (do|help)\b/.test(lower) ||
    /\bwhat are you (able|allowed) to do\b/.test(lower) ||
    /\b(how can you help|what do you do|your capabilities|what can this agent)\b/.test(lower) ||
    /\bwhat (can|could) i ask\b/.test(lower)
  );
}

export function formatAgentAbilitiesReply(): string {
  const canLines = AGENT_ABILITIES_CAN.map((a) => `• **${a.label}** — ${a.detail}`);
  const researchLines = AGENT_RESEARCH_ASSIST.map((a) => `• ${a.detail}`);
  const cannotLines = AGENT_ABILITIES_CANNOT.slice(0, 3).map(
    (a) => `• ${a.detail}`
  );

  return [
    "I'm your **investigation assistant** — I route you to platform data and actions, not autonomous analysis.",
    "",
    "**I can help you:**",
    ...canLines,
    "",
    "**Research shortcuts:**",
    ...researchLines,
    "",
    "**I won't:**",
    ...cannotLines,
    "",
    "Ask about what's on screen, or tell me to search, open, enrich, or build a case.",
  ].join("\n");
}

export type ResearchAssistHint = {
  id: string;
  suggestion: string;
  examplePrompt?: string;
};

const VERDICT_OVERRIDE =
  /\b(is this|is it|are these)\b[\s\S]{0,40}\b(malicious|benign|safe|bad|good|a threat|clean)\b/i;

const VERDICT_DECISION =
  /\b(should i|do i need to|can i)\b[\s\S]{0,40}\b(block|allow|monitor|quarantine|ban)\b/i;

const SCORE_OVERRIDE = /\b(what('s| is) the (right )?score|rate this|rescore|change the score)\b/i;

const LIVE_WEB =
  /\b(search (the )?(web|internet|google)|google this|look (this )?up online|latest news on)\b/i;

const AUTONOMOUS_BRIEF =
  /\b(write (me )?(a )?(threat )?(intel )?(brief|report|assessment|analysis)|summarize (the )?threat|tell me (the )?story)\b/i;

export function detectResearchAssistHint(question: string): ResearchAssistHint | null {
  const lower = question.toLowerCase();

  if (/\b(related|similar|associated|linked|same campaign|infrastructure)\b/.test(lower)) {
    return {
      id: "research_pivot_search",
      suggestion:
        "I can't infer relationships you haven't loaded — pivot with a workbench search or open the indicator graph from Intelligence.",
      examplePrompt: "show indicators in the same cluster",
    };
  }

  if (
    /\b(evidence from (the )?(web|internet|outside)|external (sources?|research)|live (whois|sandbox))\b/.test(
      lower
    )
  ) {
    return {
      id: "research_enrich",
      suggestion:
        "I don't pull live external research — refresh vendor enrichment or search your tenant for existing evidence.",
      examplePrompt: "enrich this indicator",
    };
  }

  if (/\b(compare|versus|vs\.?|difference between)\b/.test(lower)) {
    return {
      id: "research_open_detail",
      suggestion: "Open each indicator side by side or use Compare in Lookup IDE for two IOCs.",
      examplePrompt: "open 203.0.113.10",
    };
  }

  return null;
}

export function isAutonomousVerdictRequest(question: string): boolean {
  return (
    VERDICT_OVERRIDE.test(question) ||
    VERDICT_DECISION.test(question) ||
    SCORE_OVERRIDE.test(question)
  );
}

export function isLiveWebResearchRequest(question: string): boolean {
  return LIVE_WEB.test(question);
}

export function isAutonomousBriefRequest(question: string): boolean {
  return AUTONOMOUS_BRIEF.test(question);
}

export function autonomousVerdictRedirect(): string {
  return (
    "I don't apply verdicts or block/allow decisions — those come from **computed evidence** on the indicator.\n\n" +
    "Open the score chip and **Intelligence** tab for the decomposition, then enrich or add evidence if gaps remain. " +
    'I can **enrich**, **search**, or **generate a report** to support your call.'
  );
}

export function liveWebResearchRedirect(): string {
  return (
    "I don't search the open web — only what's already in your tenant.\n\n" +
    "Use **enrich** to refresh vendor sources, or **search** the workbench for related indicators and cases."
  );
}

export function autonomousBriefRedirect(): string {
  return (
    "I don't write standalone threat assessments — the platform shows **evidence and computed verdicts**, not AI narrative briefs.\n\n" +
    "On an indicator, use **Generate report** for an exportable CTI-style summary from platform facts, or ask me to open enrichment and evidence tabs."
  );
}
