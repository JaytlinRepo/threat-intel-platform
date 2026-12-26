/**
 * Searchable documentation index for Lookup guides + API v1.
 * Keep entries aligned with section ids / anchors on those pages.
 */

import {
  docsReleasePath,
  listDocsReleases,
  releaseHighlights,
} from "@/lib/docs/releases";
import { listNewsPosts } from "@/lib/news/posts";

export type DocsGuide = "lookup" | "releases" | "news" | "skills" | "mcp" | "api";

export interface DocsSearchEntry {
  id: string;
  guide: DocsGuide;
  title: string;
  href: string;
  /** Extra terms for matching (methods, paths, synonyms). */
  keywords: string[];
  blurb: string;
}

const LOOKUP_ENTRIES: DocsSearchEntry[] = [
  {
    id: "lookup-start",
    guide: "lookup",
    title: "Get started",
    href: "/docs#start",
    keywords: ["signup", "sign up", "create account", "login", "sign in"],
    blurb: "Create an account, sign in, and open Lookup.",
  },
  {
    id: "lookup-verify",
    guide: "lookup",
    title: "Verify your account",
    href: "/docs#verify",
    keywords: ["email", "verification", "confirm"],
    blurb: "Confirm your email before researching indicators.",
  },
  {
    id: "lookup-first",
    guide: "lookup",
    title: "Run your first lookup",
    href: "/docs#first-lookup",
    keywords: ["search", "indicator", "ip", "domain", "hash", "url", "email"],
    blurb: "Paste an indicator and press Enter to research it.",
  },
  {
    id: "lookup-detail",
    guide: "lookup",
    title: "Read a result",
    href: "/docs#detail",
    keywords: ["score", "verdict", "sources", "evidence", "detail"],
    blurb: "Score, sources, and tabs on an indicator result.",
  },
  {
    id: "lookup-agent",
    guide: "lookup",
    title: "Investigation assistant",
    href: "/docs#agent",
    keywords: ["assistant", "agent", "chat", "questions"],
    blurb: "Ask bounded questions about the current indicator.",
  },
  {
    id: "lookup-reports",
    guide: "lookup",
    title: "Reports & sharing",
    href: "/docs#reports",
    keywords: ["export", "pdf", "share", "report"],
    blurb: "Export or share a report from the result.",
  },
  {
    id: "lookup-account",
    guide: "lookup",
    title: "Plan, usage & settings",
    href: "/docs#account",
    keywords: ["billing", "plan", "usage", "settings", "profile"],
    blurb: "Manage plan, usage, and account preferences.",
  },
];

const RELEASES_ENTRIES: DocsSearchEntry[] = [
  {
    id: "releases-index",
    guide: "releases",
    title: "Releases",
    href: "/docs/releases",
    keywords: ["changelog", "what's new", "whats new", "release notes", "shipped"],
    blurb: "What's new in Lookup — shipped features and product changes.",
  },
  ...listDocsReleases().map((release) => ({
    id: `release-${release.id}`,
    guide: "releases" as const,
    title: release.title,
    href: docsReleasePath(release),
    keywords: [release.date, ...releaseHighlights(release).slice(0, 6)],
    blurb: release.summary,
  })),
];

const NEWS_ENTRIES: DocsSearchEntry[] = [
  {
    id: "news-index",
    guide: "news",
    title: "News",
    href: "/news",
    keywords: ["product news", "learn", "features", "capabilities", "walkthrough", "direction"],
    blurb: "Features, capabilities, walkthroughs, and product direction.",
  },
  ...listNewsPosts().map((post) => ({
    id: `news-${post.slug}`,
    guide: "news" as const,
    title: post.title,
    href: `/news/${post.slug}`,
    keywords: [post.date, post.category, post.dek, ...(post.highlights ?? []).slice(0, 3)],
    blurb: post.dek,
  })),
];

const SKILLS_ENTRIES: DocsSearchEntry[] = [
  {
    id: "skills-overview",
    guide: "skills",
    title: "Skills overview",
    href: "/docs/skills#skills",
    keywords: ["skill", "skills", "playbook", "recommend"],
    blurb: "Analyst playbooks the assistant loads when a question matches.",
  },
  {
    id: "skills-manage",
    guide: "skills",
    title: "Install and manage Skills",
    href: "/docs/skills#skills-manage",
    keywords: [
      "install",
      "catalog",
      "custom skill",
      "enable",
      "disable",
      "connections",
      "phishing-triage",
      "/phishing-triage",
    ],
    blurb: "Account → Connections → Skills, or History ▾ → Skills.",
  },
  {
    id: "skills-match",
    guide: "skills",
    title: "How Skills matching works",
    href: "/docs/skills#skills-match",
    keywords: ["slash", "match", "description", "/phishing-triage"],
    blurb: "Force with /name or match on description overlap.",
  },
  {
    id: "skills-limits",
    guide: "skills",
    title: "What Skills are not",
    href: "/docs/skills#skills-limits",
    keywords: ["playbook", "automation", "mcp"],
    blurb: "Recommend-only — separate from Remote MCP.",
  },
];

const API_SECTION_ENTRIES: DocsSearchEntry[] = [
  {
    id: "api-overview",
    guide: "api",
    title: "API v1 overview",
    href: "/docs/api#overview",
    keywords: ["rest", "developer", "reference", "base path"],
    blurb: "How to call tenant-scoped REST under /api/v1.",
  },
  {
    id: "api-auth",
    guide: "api",
    title: "Authentication",
    href: "/docs/api#auth",
    keywords: ["bearer", "token", "api key", "authorization", "personal api tokens"],
    blurb: "Authorize with a Bearer personal API token.",
  },
  {
    id: "api-conventions",
    guide: "api",
    title: "Conventions",
    href: "/docs/api#conventions",
    keywords: ["pagination", "page token", "limit", "soft delete", "context"],
    blurb: "Pagination, soft-delete, and no bare indicators.",
  },
  {
    id: "api-errors",
    guide: "api",
    title: "Errors",
    href: "/docs/api#errors",
    keywords: ["401", "403", "404", "400", "error"],
    blurb: "JSON error shapes for failed requests.",
  },
  {
    id: "api-endpoints",
    guide: "api",
    title: "Endpoint catalog",
    href: "/docs/api#endpoints",
    keywords: ["routes", "list", "catalog"],
    blurb: "All documented /api/v1 routes.",
  },
  {
    id: "api-examples",
    guide: "api",
    title: "Mock requests & responses",
    href: "/docs/api#examples",
    keywords: ["curl", "mock", "example", "sample"],
    blurb: "curl and sample JSON for each endpoint.",
  },
];

const MCP_ENTRIES: DocsSearchEntry[] = [
  {
    id: "mcp-overview",
    guide: "mcp",
    title: "Connect via remote MCP",
    href: "/docs/mcp#mcp",
    keywords: ["mcp", "model context protocol", "remote", "streamable http"],
    blurb: "Remote MCP for personal indicator research from any MCP client.",
  },
  {
    id: "mcp-auth",
    guide: "mcp",
    title: "MCP authorization",
    href: "/docs/mcp#mcp-auth",
    keywords: ["bearer", "token", "api key", "pk_live", "authorize", "account", "sign in"],
    blurb: "A Lookup account holder must authorize a token before MCP works.",
  },
  {
    id: "mcp-connect",
    guide: "mcp",
    title: "MCP client setup",
    href: "/docs/mcp#mcp-connect",
    keywords: ["mcpServers", "headers", "url", "remote mcp"],
    blurb: "Register Lookup as a remote Streamable HTTP MCP server.",
  },
  {
    id: "mcp-tools",
    guide: "mcp",
    title: "Lookup MCP tools",
    href: "/docs/mcp#mcp-tools",
    keywords: [
      "lookup_indicator",
      "bulk_lookup_indicators",
      "get_lookup_session",
      "list_lookup_history",
      "get_lookup_report",
      "suggest_indicators",
    ],
    blurb: "lookup_indicator, bulk_lookup_indicators, history, report, and suggest tools.",
  },
  {
    id: "mcp-examples",
    guide: "mcp",
    title: "Lookup MCP mock calls",
    href: "/docs/mcp#mcp-examples",
    keywords: ["tools/call", "json-rpc", "mock"],
    blurb: "Sample JSON-RPC tools/call payloads and results.",
  },
  {
    id: "mcp-http-bulk",
    guide: "mcp",
    title: "HTTP bulk lookup",
    href: "/docs/mcp#mcp-http-bulk",
    keywords: [
      "/api/lookup/bulk",
      "bulk lookup",
      "upload list",
      "csv",
      "rest",
      "http api",
    ],
    blurb: "POST /api/lookup/bulk with the same token as MCP. Results are not saved.",
  },
  {
    id: "mcp-quotas",
    guide: "mcp",
    title: "MCP plans & limits",
    href: "/docs/mcp#mcp-quotas",
    keywords: ["quota", "usage", "billing", "limits", "tier", "free", "pro", "max", "plan"],
    blurb: "Remote MCP still enforces your Lookup plan tier and daily limits.",
  },
];

function exampleAnchor(method: string, path: string): string {
  return `ex-${method.toLowerCase()}-${path.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
}

/** Built at module load from the developer catalog + examples. */
export function buildApiEndpointSearchEntries(input: {
  endpoints: { method: string; path: string; summary: string; notes?: string }[];
}): DocsSearchEntry[] {
  return input.endpoints.map((endpoint) => ({
    id: `api-${endpoint.method}-${endpoint.path}`,
    guide: "api" as const,
    title: `${endpoint.method} ${endpoint.path}`,
    href: `/docs/api#${exampleAnchor(endpoint.method, endpoint.path)}`,
    keywords: [
      endpoint.method,
      endpoint.path,
      endpoint.path.replace("/api/v1/", ""),
      ...(endpoint.notes ? [endpoint.notes] : []),
    ],
    blurb: endpoint.summary,
  }));
}

export function buildDocsSearchIndex(input: {
  endpoints: { method: string; path: string; summary: string; notes?: string }[];
}): DocsSearchEntry[] {
  return [
    ...LOOKUP_ENTRIES,
    ...RELEASES_ENTRIES,
    ...NEWS_ENTRIES,
    ...SKILLS_ENTRIES,
    ...MCP_ENTRIES,
    ...API_SECTION_ENTRIES,
    ...buildApiEndpointSearchEntries(input),
  ];
}

export function searchDocs(
  entries: DocsSearchEntry[],
  query: string,
  limit = 8
): DocsSearchEntry[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [];

  const tokens = normalized.split(/\s+/).filter(Boolean);
  const scored: { entry: DocsSearchEntry; score: number }[] = [];

  for (const entry of entries) {
    const haystack = [
      entry.title,
      entry.blurb,
      ...entry.keywords,
    ]
      .join(" ")
      .toLowerCase();

    let score = 0;
    let matchedAll = true;
    for (const token of tokens) {
      if (!haystack.includes(token)) {
        matchedAll = false;
        break;
      }
      if (entry.title.toLowerCase().includes(token)) score += 4;
      else if (entry.keywords.some((k) => k.toLowerCase().includes(token))) score += 3;
      else score += 1;
    }
    if (!matchedAll) continue;
    if (entry.title.toLowerCase().startsWith(normalized)) score += 5;
    scored.push({ entry, score });
  }

  return scored
    .sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title))
    .slice(0, limit)
    .map((row) => row.entry);
}

export function guideLabel(guide: DocsGuide): string {
  switch (guide) {
    case "lookup":
      return "Lookup";
    case "releases":
      return "Releases";
    case "news":
      return "News";
    case "skills":
      return "Skills";
    case "mcp":
      return "Remote MCP";
    case "api":
      return "API v1";
  }
}
