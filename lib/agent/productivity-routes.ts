// Analyst-safe personal account navigation — not admin profile or backend areas.

import { hasNavigationIntent, type AppNavTarget } from "./app-routes";
import { isAdminOrBackendQuestion } from "./platform-help";

const ADMIN_PROFILE_DESTINATION =
  /\b(team members?|cases? (and|&) workload|analyst quality|connectors?|service principals?|webhooks?|identity provider|audit (destination|log)|tenant settings?|consortium)\b/i;

interface ProductivityRoute {
  patterns: RegExp[];
  href: string;
  label: string;
}

const ANALYST_PRODUCTIVITY_ROUTES: ProductivityRoute[] = [
  {
    patterns: [
      /\bsubmit\b.*\bindicators?\b/i,
      /\bindicators?\b.*\bsubmit\b/i,
      /\bbulk submit\b/i,
    ],
    href: "/profile/submit-indicator",
    label: "Go to submit indicator",
  },
  {
    patterns: [/\bnotifications?\b/i, /\balert preferences?\b/i],
    href: "/profile/notifications",
    label: "Go to notifications",
  },
  {
    patterns: [/\bpersonal api\b/i, /\bapi tokens?\b/i],
    href: "/profile/api-keys",
    label: "Go to personal API tokens",
  },
  {
    patterns: [/\b(my )?activity\b/i, /\bactivity log\b/i],
    href: "/profile/activity",
    label: "Go to activity",
  },
  {
    patterns: [/\b(my )?(account|profile)\b/i],
    href: "/profile/account",
    label: "Go to profile",
  },
];

export type ProductivityNavigationResult = AppNavTarget | "admin-blocked" | null;

export function isAdminProfileNavigation(question: string): boolean {
  return ADMIN_PROFILE_DESTINATION.test(question);
}

export function resolveProductivityNavigation(question: string): ProductivityNavigationResult {
  if (!hasNavigationIntent(question)) return null;

  if (isAdminOrBackendQuestion(question) || isAdminProfileNavigation(question)) {
    return "admin-blocked";
  }

  const lower = question.toLowerCase();
  for (const route of ANALYST_PRODUCTIVITY_ROUTES) {
    if (route.patterns.some((pattern) => pattern.test(lower))) {
      return { href: route.href, label: route.label };
    }
  }

  return null;
}
