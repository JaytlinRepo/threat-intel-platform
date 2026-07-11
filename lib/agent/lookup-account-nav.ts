/**
 * Lookup account operations — the agent pulls up the right settings / account
 * page when the user asks where something lives ("change my password", "where's
 * my billing", "how much is left on my plan"). These are Lookup-product routes
 * under /lookup/account and /lookup/billing, distinct from the enterprise
 * /profile surfaces handled in platform-help.ts.
 *
 * Kept deliberately conservative: a match requires account-framed wording so
 * indicator research questions ("privacy of this domain") don't get hijacked
 * into a navigation.
 */

import {
  LOOKUP_ACCOUNT_CONNECTIONS_PATH,
  LOOKUP_ACCOUNT_LEGAL_PATH,
  LOOKUP_ACCOUNT_PATH,
  LOOKUP_ACCOUNT_PRIVACY_PATH,
  LOOKUP_ACCOUNT_SETTINGS_PATH,
  LOOKUP_ACCOUNT_SUPPORT_PATH,
  LOOKUP_ACCOUNT_USAGE_PATH,
} from "@/lib/lookup-product";
import type { AgentProposedAction } from "./types";

export interface LookupAccountNavMatch {
  topicId: string;
  answer: string;
  navigation: { href: string; label: string };
}

interface AccountTopic {
  id: string;
  patterns: RegExp[];
  answer: string;
  navigation: { href: string; label: string };
}

/**
 * Ordered most-specific first — ties break toward the earlier entry, so
 * "change my password" beats the generic "account settings" catch-all.
 */
const ACCOUNT_TOPICS: AccountTopic[] = [
  {
    id: "password",
    // Guarded against attack vocabulary ("password spray/spraying/stuffing").
    patterns: [
      /\b(reset|change|update|forgot|set|choose|new)\b[^.]*\bpass(word|phrase|code)\b/i,
      /\bmy password\b/i,
      /\bpassword\b(?![^.]*\b(spray|spraying|stuffing|brute|dump|leak|crack|attack|reuse)\b)/i,
    ],
    answer:
      "You can change your password in **Account → Settings**, in the profile section — enter your current password, then the new one. I can take you there.",
    navigation: { href: LOOKUP_ACCOUNT_SETTINGS_PATH, label: "Open account settings" },
  },
  {
    id: "profile",
    patterns: [
      /\b(change|update|edit|set)\b.*\b(my )?(name|display name|full name|email( address)?)\b/i,
      /\bmy (name|email)\b/i,
      /\b(verify|confirm)\b.*\bemail\b/i,
      /\b(edit|update)\b.*\bprofile\b/i,
    ],
    answer:
      "Your name and email live in **Account → Settings**, in the profile section. You can update your display name and re-send email verification there.",
    navigation: { href: LOOKUP_ACCOUNT_SETTINGS_PATH, label: "Open account settings" },
  },
  {
    id: "notifications",
    patterns: [
      /\bnotification(s| settings| preferences)?\b/i,
      /\bemail (alerts?|preferences?|settings?|updates?)\b/i,
      /\bunsubscribe\b/i,
      /\b(turn off|stop|disable|mute)\b.*\bemails?\b/i,
    ],
    answer:
      "Email and notification preferences are under **Account → Settings → Notifications** — toggle which updates you get and save. I can open it for you.",
    navigation: { href: LOOKUP_ACCOUNT_SETTINGS_PATH, label: "Open notification settings" },
  },
  {
    id: "language",
    patterns: [
      /\b(change|set|switch)\b.*\blanguage\b/i,
      /\blanguage (setting|preference)\b/i,
      /\blocale\b/i,
      /\btranslat(e|ion)\b/i,
    ],
    answer:
      "You can change the interface language in **Account → Settings**, at the bottom under language. I can take you there.",
    navigation: { href: LOOKUP_ACCOUNT_SETTINGS_PATH, label: "Open account settings" },
  },
  {
    id: "plan-usage",
    // "limit"/"usage" alone collide with research ("rate limit on this IP"),
    // so require account framing: my plan, my usage, allowance left, upgrade.
    patterns: [
      /\b(my|current) (plan|tier|subscription|usage|quota|allowance)\b/i,
      /\bhow many (lookups?|reports?|briefs?|searches?|edits?)\b/i,
      /\b(lookups?|reports?|briefs?|edits?)\b[^.]*\b(left|remaining|today|used up|run out)\b/i,
      /\b(usage|quota|allowance|limit)\b[^.]*\b(reset|renew|left|remaining|per day|daily|monthly)\b/i,
      /\bupgrade (my )?(plan|account|subscription|tier)?\b/i,
      /\b(what|which) plan (am i|do i)\b/i,
      /\bfree tier\b/i,
    ],
    answer:
      "**Account → Plan & usage** shows your current plan, how much of your daily/monthly allowance is left, and the upgrade options. Opening it for you.",
    navigation: { href: LOOKUP_ACCOUNT_USAGE_PATH, label: "Open plan & usage" },
  },
  {
    id: "billing",
    patterns: [
      /\bbilling\b/i,
      /\b(payment|pay(ment)? method|card|credit card)\b/i,
      /\b(invoice|receipt|charge)s?\b/i,
      /\b(cancel|downgrade)\b.*\b(plan|subscription)\b/i,
      /\bcancel my (plan|subscription|account)\b/i,
      /\bmanage (my )?(billing|subscription)\b/i,
    ],
    answer:
      "Billing lives in **Account → Plan & usage**. Upgrades collect payment on-site; to update a card, download invoices, downgrade, or cancel, use **Manage billing** there — it opens the secure billing portal.",
    navigation: { href: LOOKUP_ACCOUNT_USAGE_PATH, label: "Open plan & usage" },
  },
  {
    id: "privacy",
    patterns: [
      /\b(export|download)\b.*\b(my )?data\b/i,
      /\bdelete\b.*\b(my )?(account|data)\b/i,
      /\bmy (data|privacy)\b/i,
      /\bgdpr\b/i,
      /\bdata (export|deletion|retention)\b/i,
      /\bwipe\b.*\baccount\b/i,
    ],
    answer:
      "**Account → Privacy** is where you handle your data — export what we hold or request deletion. I can open it for you.",
    navigation: { href: LOOKUP_ACCOUNT_PRIVACY_PATH, label: "Open privacy" },
  },
  {
    id: "support",
    patterns: [
      /\b(support|help ?desk)\b/i,
      /\bcontact (us|support|you|someone|the team)\b/i,
      /\breport (a )?(problem|bug|issue|error)\b/i,
      /\b(get|need) help\b/i,
      /\breach (you|someone|support)\b/i,
    ],
    answer:
      "For help or to reach the team, go to **Account → Support** — you can send us a message there. Opening it for you.",
    navigation: { href: LOOKUP_ACCOUNT_SUPPORT_PATH, label: "Open support" },
  },
  {
    id: "connections",
    patterns: [
      /\bconnections?\b/i,
      /\bintegrations?\b/i,
      /\bconnect (a |an )?(tool|server|service|mcp)\b/i,
      /\badd (a |an )?(mcp|tool|server|integration)\b/i,
      /\bmcp( server| tool)?\b/i,
      /\bconnected tools?\b/i,
      /\b(shodan|urlscan|virustotal|greynoise|censys|misp)\b.*\b(connect|add|integrat|tool)\b/i,
    ],
    answer:
      "**Account → Connections** is where you connect external tools and threat-intel services (via MCP) for the agent to use while researching. Add a server there and its tools become available to the agent.",
    navigation: { href: LOOKUP_ACCOUNT_CONNECTIONS_PATH, label: "Open connections" },
  },
  {
    id: "legal",
    // "terms" alone collides with "search terms"; require legal framing.
    patterns: [
      /\bterms of (service|use)\b/i,
      /\b(tos|eula)\b/i,
      /\bprivacy policy\b/i,
      /\blegal (docs?|documents?|terms|page|stuff|info)\b/i,
      /\b(view|read|see|show|where.{0,12})\b[^.]*\b(terms|legal)\b/i,
      /\blicen[cs]e\b/i,
      /\bdata processing (agreement|addendum)\b/i,
    ],
    answer:
      "Terms, privacy policy, and other legal documents are under **Account → Legal**. I can take you there.",
    navigation: { href: LOOKUP_ACCOUNT_LEGAL_PATH, label: "Open legal" },
  },
  {
    id: "account-home",
    // "account" alone collides with "account takeover"; require my/the framing
    // or an explicit navigate verb.
    patterns: [
      /\b(my|the) account\b(?![^.]*\b(takeover|compromise|breach|hijack|hack)\b)/i,
      /\baccount (settings|page|home|area|section|menu)\b/i,
      /\b(open|go to|show|take me to|pull up|bring up)\b[^.]*\b(settings|my account|preferences)\b/i,
    ],
    answer:
      "Your account lives under the avatar menu (top-right) — plan & usage, settings, support, privacy, and legal are all there. Opening your account for you.",
    navigation: { href: LOOKUP_ACCOUNT_PATH, label: "Open account" },
  },
];

function scoreTopic(topic: AccountTopic, question: string): number {
  return topic.patterns.reduce((score, pattern) => score + (pattern.test(question) ? 1 : 0), 0);
}

/**
 * Match an account-operation question to a Lookup account destination. Returns
 * null when nothing account-framed matches, so callers fall through to research.
 */
export function matchLookupAccountNav(question: string): LookupAccountNavMatch | null {
  let best: AccountTopic | null = null;
  let bestScore = 0;
  for (const topic of ACCOUNT_TOPICS) {
    const score = scoreTopic(topic, question);
    if (score > bestScore) {
      best = topic;
      bestScore = score;
    }
  }

  if (!best || bestScore === 0) return null;

  return { topicId: best.id, answer: best.answer, navigation: best.navigation };
}

export function lookupAccountNavToAction(match: LookupAccountNavMatch): AgentProposedAction {
  return {
    id: `act_acct_${match.topicId}`,
    kind: "navigate",
    label: match.navigation.label,
    payload: { href: match.navigation.href },
  };
}
