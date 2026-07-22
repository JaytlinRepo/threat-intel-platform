// Analyst-facing platform help — what users see in the UI, not backend or admin plumbing.

import type { AgentProposedAction } from "./types";
import { ADMIN_REQUEST_REFUSAL, isInternalInfrastructureQuestion } from "./out-of-scope";

export interface PlatformHelpMatch {
  topicId: string;
  answer: string;
  navigation?: { href: string; label: string };
}

interface HelpTopic {
  id: string;
  patterns: RegExp[];
  answer: string;
  navigation?: { href: string; label: string };
}

/** Admin / infrastructure topics the agent should not explain — only redirect. */
export function isAdminOrBackendQuestion(question: string): boolean {
  return isInternalInfrastructureQuestion(question);
}

const ANALYST_TOPICS: HelpTopic[] = [
  {
    id: "agent-permissions",
    patterns: [
      /\b(ask first|auto)\b/i,
      /\b(auto|confirm)\b.*\b(act|permission|execute|approve)\b/i,
      /\bhow does the (investigation )?agent work\b/i,
      /\b(ask|agent)\s+mode\b/i,
      /\bwhat('s| is) the difference\b.*\b(ask|agent)\b/i,
    ],
    answer:
      "The investigation agent answers questions about what you see and can take action — search, open indicators, create cases, enrich, and report.\n\nUse **Ask first** to approve each proposed step, or **Auto** to run them immediately. Permission is in the bottom-left controls of the agent panel.",
  },
  {
    id: "verdict-scoring",
    patterns: [
      /\bhow (does|do) (the )?scor(e|ing)\b/i,
      /\bwhat does the (verdict )?score mean\b/i,
      /\buncertainty\b/i,
      /\bwhy is (this|it) (scored|rated)\b/i,
      /\bverdict breakdown\b/i,
    ],
    answer:
      "Scores are **computed from evidence**, not hand-tagged. On an indicator you'll see a score chip, uncertainty band, and a decomposition of contributing evidence (source, recency, independence).\n\nOpen the **Intelligence** tab for the full factor list. Mass scanners and low-confidence bundles are labeled so volume doesn't drown signal.",
  },
  {
    id: "source-attribution",
    patterns: [
      /\b(do (you|we)|does (the|this) (assessment|verdict|score|agent))\b[\s\S]{0,32}\b(give|show|name|list|include|cite|attribute)\b[\s\S]{0,20}\b(sources?|vendors?)\b/i,
      /\b(give|show|name|list|cite|include|attribute)\b[\s\S]{0,20}\b(the )?(sources?|vendors?)\b[\s\S]{0,24}\b(assessment|verdict|clause|signal|line|score)\b/i,
      /\b(source|vendor)\s+(attribution|provenance)\b/i,
      /\bsource[- ]agnostic\b/i,
      /\bwhere (does|do) (this|the|these|it|they)\b[\s\S]{0,30}\bcome from\b/i,
    ],
    answer:
      "Every answer is built from the vendors configured for you, and those **exact sources are what I disclose** — each reply cites the vendors it actually drew on, and nothing it didn't.\n\nThe verdict and signal lines stay **source-agnostic** for readability (you see a *count* of contributing sources, not a vendor stamped on each line), but the sources themselves are attached as citations. Ask me to **summarize the vendor claims** (or **generate a brief**) and I'll break the evidence down **per vendor**.",
  },
  {
    id: "submit-indicator",
    patterns: [
      /\bhow (do i|to) submit\b/i,
      /\bsubmit (an |an? )?indicator\b/i,
      /\bcompleteness gaps?\b/i,
      /\bvalidation layers?\b/i,
      /\bbulk submit\b/i,
    ],
    answer:
      "Submit from **My account → Submit indicator** (or **Bulk / upload** on the same flow). You need a value, activity tags, and real observation context — the form runs schema and quality checks before ingest.\n\n**Upload report** accepts PDF, Word (.doc/.docx), CSV, TXT, JSON, STIX bundles, and prose (markdown / log / email). Document text is extracted and scanned for IOCs, then you attach shared analytical context before they land in inventory (each IOC stays linked to that source report). Bulk import then **enriches in the background**; opening an indicator pauses the batch and enriches that record first. After vendor enrichment on single submit, **completeness gaps** ask for missing analytical slots; answer them or mark **I don't know** before submitting.",
    navigation: { href: "/profile/submit-indicator", label: "Go to submit indicator" },
  },
  {
    id: "enrichment",
    patterns: [
      /\b(enrich|enrichment|refresh from sources|vendor)\b/i,
      /\bhow (does|do) grey ?noise|virus ?total|mandiant\b/i,
    ],
    answer:
      "Vendor enrichment pulls **source resources** (GreyNoise, VirusTotal, etc.) into evidence — it does not replace your analyst context.\n\nOn an indicator, use **Refresh from sources** on the Intelligence tab. On submit, enrichment runs automatically when keys are configured. Vendor claims appear as evidence cards you can inspect.",
  },
  {
    id: "cases",
    patterns: [
      /\bhow (do|to) (cases?|investigations?) work\b/i,
      /\bcase (status|state|template)\b/i,
      /\bcreate (a )?case\b/i,
      /\b@(mention|mentions)\b/i,
    ],
    answer:
      "Cases live under **Workbench → Cases**. Each case moves through investigation states (open, suspended, resolved variants). Templates (phishing, ransomware, nation-state, etc.) pre-fill structure.\n\nLink indicators, add notes with **@mentions** for teammates, and track timeline entries. In **Agent** mode you can say *start a phishing investigation* to open a template.",
    navigation: { href: "/workbench/cases", label: "Go to cases" },
  },
  {
    id: "workbench-search",
    patterns: [
      /\bhow (does|do) search work\b/i,
      /\bstructured search\b/i,
      /\bworkbench (query|filter)\b/i,
      /\bnatural language search\b/i,
      /\bexport (csv|excel)\b/i,
    ],
    answer:
      "The workbench query bar accepts **natural language** and structured tokens (`state:published`, `tag:c2`, date windows, etc.). Results filter the active tab (indicators, cases, events, watchlists).\n\nSaved filters and exports are available from the workbench chrome. Try *show indicators from the last 7 days* in Agent mode to run a search.",
    navigation: { href: "/workbench/indicators", label: "Go to workbench indicators" },
  },
  {
    id: "enterprise-lookup",
    patterns: [
      /\bhow (does|do) lookup work\b/i,
      /\b(personal )?research lookup\b/i,
      /\blookup vs (inventory|submit|workbench)\b/i,
      /\b(what('s| is)|difference between)\b.*\blookup\b/i,
      /\bdoes lookup (add|submit|create).*(inventory|indicator)\b/i,
    ],
    answer:
      "**Lookup** (top nav) is **personal research**: paste an IOC, enrich with your tenant’s vendors, and keep the session in your history. It does **not** add indicators to inventory or skip submit validation.\n\nUse **Workbench → Indicators** for tenant records, and **Submit indicator** when you want something in inventory with analytical context. In Agent mode say *open lookup* or *look up 203.0.113.50*.",
    navigation: { href: "/research", label: "Go to Lookup" },
  },
  {
    id: "dashboards",
    patterns: [
      /\b(live|patterns|trends)\b.*\b(dashboard|view|tab)\b/i,
      /\bwhat('s| is) the difference\b.*\b(live|patterns|trends)\b/i,
      /\bhow (do|does) dashboards work\b/i,
    ],
    answer:
      "**Live** — what needs attention now: relevance-ranked queue, IR coverage, calibration.\n\n**Patterns** — indicator population this week: volume, IR matches, bypass causes, top scored.\n\n**Trends** — longer horizons (30/90 days) for volume and outcome trends.\n\nSwitch lenses from the tabs at the top of Dashboards.",
    navigation: { href: "/dashboards", label: "Go to dashboards" },
  },
  {
    id: "disposition",
    patterns: [
      /\b(disposition|closed[- ]loop|blocked|bypassed|false positive)\b/i,
      /\brecord (a )?disposition\b/i,
    ],
    answer:
      "Dispositions close the loop between your verdict and what detection actually did. On an indicator **Activity** tab, use **Record disposition** to log blocked, bypassed, false positive, or no encounter — with optional bypass cause notes.\n\nThe Live dashboard **calibration** card compares high scores to real outcomes over 30 days.",
  },
  {
    id: "reports",
    patterns: [
      /\b(generate|export) (a )?report\b/i,
      /\bindicator report\b/i,
    ],
    answer:
      "Open an indicator and use **Generate report** (or the Reports tab) for a CTI-style export: headline, maliciousness assessment, environment context, and evidence table.\n\nIn Agent mode: *generate a report for this indicator*.",
  },
  {
    id: "lifecycle",
    patterns: [
      /\b(promote|published|provisional|deprecate)\b/i,
      /\bindicator (state|lifecycle)\b/i,
    ],
    answer:
      "New submissions land as **provisional**. **Promote** moves an indicator to **published** after peer review. **Deprecate** retires false positives or bad submissions — they stay searchable but marked deprecated.",
  },
  {
    id: "intelligence-requirements",
    patterns: [
      /\b(intelligence requirements?|pirs?|ir coverage)\b/i,
      /\bwhat (is|are) (an )?ir\b/i,
      /\bmatch rules?\b/i,
    ],
    answer:
      "**Intelligence requirements** (PIRs) are questions your team tracks — e.g. ransomware initial access. Indicators matching an IR show chips on triage rows and dashboard coverage tiles.\n\nMatch rules are configured on each requirement's detail page; your queue reflects those rules automatically.",
    navigation: { href: "/intelligence/requirements", label: "Go to intelligence requirements" },
  },
  {
    id: "watchlists",
    patterns: [/\bwatchlists?\b/i, /\bsaved searches?\b/i],
    answer:
      "**Watchlists** still track IOC values behind the scenes — matches surface on the Live dashboard queue. Create a watchlist alert from a **saved search** on the Indicators tab. For a personal investigation scratchpad (notes, attributes, charts), use **IRE** (Individual Research Environment) in the top nav.",
    navigation: { href: "/ire", label: "Go to IRE" },
  },
  {
    id: "analyst-workspace",
    patterns: [
      /\bire\b/i,
      /\bindividual research environment\b/i,
      /\banalyst (tab|workspace|space)\b/i,
      /\bpersonal investigation\b/i,
      /\bscratchpad\b/i,
    ],
    answer:
      "**IRE** (Individual Research Environment) is your personal investigation area: notes, freeform attributes, pinned indicators, and charts. Content is saved on this device and is not shared with the team.\n\nAsk me to **create**, **rename**, **edit**, or **delete** items (e.g. “create a note in IRE called Hypothesis”), **list what's in IRE**, or **add this indicator to IRE** when a record is open.",
    navigation: { href: "/ire", label: "Go to IRE" },
  },
  {
    id: "activity-log",
    patterns: [/\b(activity log|my activity|what happened)\b/i, /\bplatform events?\b/i],
    answer:
      "**My account → Activity** shows platform events you can see: submissions, promotions, enrichments, case changes, and dispositions. Filter by scope when you need a specific indicator or case.",
    navigation: { href: "/profile/activity", label: "Go to activity" },
  },
  {
    id: "notifications",
    patterns: [/\bnotifications?\b/i, /\balerts?\b.*\b(email|in[- ]app)\b/i],
    answer:
      "Personal notification preferences live under **My account → Notifications** — choose which in-app and email alerts you receive for cases, mentions, and indicator activity.",
    navigation: { href: "/profile/notifications", label: "Go to notifications" },
  },
  {
    id: "personal-api",
    patterns: [/\bpersonal api\b/i, /\bapi tokens?\b/i, /\bautomation token\b/i],
    answer:
      "**My account → Personal API tokens** lets you create tokens for scripts and tools you run — scoped to your user, separate from platform connector credentials (which admins manage).",
    navigation: { href: "/profile/api-keys", label: "Go to personal API tokens" },
  },
  {
    id: "threat-actors",
    patterns: [/\bthreat (actors?|groups?)\b/i, /\battribution\b/i, /\bclusters?\b/i],
    answer:
      "**Intelligence → Threat actors** shows canonical groups, aliases, campaigns, and linked indicators. **Clusters** group indicators by shared attributes. Use the graph view when you need to see relationships spatially.",
    navigation: { href: "/intelligence/threat-groups", label: "Go to threat actors" },
  },
];

function scoreTopic(topic: HelpTopic, question: string): number {
  return topic.patterns.reduce((score, pattern) => score + (pattern.test(question) ? 1 : 0), 0);
}

export function matchPlatformHelp(question: string): PlatformHelpMatch | null {
  if (isAdminOrBackendQuestion(question)) {
    return { topicId: "admin-redirect", answer: ADMIN_REQUEST_REFUSAL };
  }

  let best: HelpTopic | null = null;
  let bestScore = 0;
  for (const topic of ANALYST_TOPICS) {
    const score = scoreTopic(topic, question);
    if (score > bestScore) {
      best = topic;
      bestScore = score;
    }
  }

  if (!best || bestScore === 0) return null;

  return {
    topicId: best.id,
    answer: best.answer,
    navigation: best.navigation,
  };
}

export function platformHelpToActions(match: PlatformHelpMatch): AgentProposedAction[] | undefined {
  if (!match.navigation) return undefined;
  return [
    {
      id: `act_help_${match.topicId}`,
      kind: "navigate",
      label: match.navigation.label,
      payload: { href: match.navigation.href },
    },
  ];
}
