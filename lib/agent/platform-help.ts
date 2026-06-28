// Analyst-facing platform help — what users see in the UI, not backend or admin plumbing.
// Used by the investigation agent in Ask mode for productivity questions.

import type { AgentProposedAction } from "./types";
import { ADMIN_REQUEST_REFUSAL } from "./out-of-scope";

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
const ADMIN_OR_BACKEND_TOPIC =
  /\b(webhooks?|service principals?|scim|sso|saml|entra|identity provider|audit destination|audit log export|connectors? setup|integration credentials?|api secret|key vault|postgres|prisma|database migration|inngest|ops console|platform operator|tenant subscription|customer[- ]managed key|cmk|rls|row[- ]level|cloudflare|azure infra|deployment|backend|infrastructure)\b/i;

const ADMIN_NAV_INTENT =
  /\b(configure|set up|setup|provision|rotate|manage)\b.*\b(integrations?|connectors?|webhooks?|identity|sso|scim|service principals?|audit|tenant|team members?|consortium)\b/i;

const ANALYST_TOPICS: HelpTopic[] = [
  {
    id: "agent-modes",
    patterns: [
      /\b(ask|agent)\s+mode\b/i,
      /\bwhat('s| is) the difference\b.*\b(ask|agent)\b/i,
      /\b(auto|confirm)\b.*\b(act|permission|execute)\b/i,
      /\bhow does the (investigation )?agent work\b/i,
    ],
    answer:
      "**Ask** answers questions about what you see and can suggest navigation — it won't change data without you approving an action.\n\n**Agent** proposes concrete steps (search, open an indicator, create a case, enrich, report). With **Ask first** you approve each step; with **Auto** it runs proposed steps immediately.\n\nUse the controls at the bottom-left of the chat panel to switch modes.",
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
    id: "submit-indicator",
    patterns: [
      /\bhow (do i|to) submit\b/i,
      /\bsubmit (an |an? )?indicator\b/i,
      /\bcompleteness gaps?\b/i,
      /\bvalidation layers?\b/i,
      /\bbulk submit\b/i,
    ],
    answer:
      "Submit from **My account → Submit indicator** (or bulk paste on the same flow). You need a value, activity tags, and real observation context — the form runs schema and quality checks before ingest.\n\nAfter vendor enrichment, **completeness gaps** ask for missing analytical slots; answer them or mark **I don't know** before submitting. Bulk import shares one context block across many IOCs.",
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
      "**Watchlists** track IOC values you care about across the inventory. Create and manage them under **Workbench → Watchlists**; matching indicators surface when values appear.",
    navigation: { href: "/workbench/watchlists", label: "Go to watchlists" },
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

export function isAdminOrBackendQuestion(question: string): boolean {
  return ADMIN_OR_BACKEND_TOPIC.test(question) || ADMIN_NAV_INTENT.test(question);
}

export { ADMIN_REQUEST_REFUSAL as ADMIN_TOPIC_REDIRECT } from "./out-of-scope";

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
      status: "pending",
    },
  ];
}
