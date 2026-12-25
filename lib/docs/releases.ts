/**
 * Public Lookup / platform release notes for `/docs/releases`.
 * Newest first. Edit this file when shipping user-visible changes;
 * product-update emails can CTA here by default.
 */

export const DOCS_RELEASES_PATH = "/docs/releases";

export type DocsReleaseLink = {
  href: string;
  label: string;
};

export type DocsRelease = {
  /** Stable id — used as page anchor (`#2026-07-14-skills`). */
  id: string;
  /** ISO date (YYYY-MM-DD) for display + sorting. */
  date: string;
  title: string;
  summary: string;
  highlights: string[];
  links?: DocsReleaseLink[];
};

export const DOCS_RELEASES: readonly DocsRelease[] = [
  {
    id: "2026-12-24-1-5-blog-on-this-page",
    date: "2026-12-24",
    title: "1.5 — On this page for News Blog",
    summary:
      "Bloggers get an automatic section list on published posts. These write tools are for News Blog writers only — Lookup, tenant Admin, and Developer accounts do not get them unless they also have the blogger grant.",
    highlights: [
      "Only bloggers can use this. The grant is the News Blog write flag, not a Role. Tenant Admin does not unlock the composer.",
      "In the blog body, add ## section headings and ### subheadings (or Heading in the toolbar). Two or more sections produce an On this page card with jump links.",
      "Main sections are numbered. Subheadings nest under their section with bullets.",
      "Anchor ids are generated from the heading text — What happened becomes #what-happened. Duplicate titles get a suffix (-2). You cannot set a custom id, and you cannot turn auto-ids off.",
      "To link to a section from the body, use a markdown hash that matches that slug, for example [FAQ](#faq).",
      "Readers of a published post still see On this page. Only bloggers can write the headings that create it.",
    ],
    links: [
      { href: "/news?category=blog", label: "News Blog" },
      { href: "/news/blog/new", label: "Write a post" },
    ],
  },
  {
    id: "2026-07-14-docs-skills-mcp",
    date: "2026-07-14",
    title: "1.4 — Skills, Remote MCP docs, and Releases",
    summary:
      "Documentation tabs for Skills and Remote MCP, plus this Releases page for shipped changes.",
    highlights: [
      "Skills guide — install playbooks, slash matching, and recommend-only limits.",
      "Remote MCP as its own docs tab (same pattern as API v1).",
      "Releases tab — changelog product-update emails can link to.",
    ],
    links: [
      { href: "/docs/skills", label: "Skills docs" },
      { href: "/docs/mcp", label: "Remote MCP docs" },
    ],
  },
  {
    id: "2026-07-14-skills",
    date: "2026-07-14",
    title: "1.3 — Skills for the Investigation assistant",
    summary:
      "Install catalog or custom playbooks that the assistant can load when your question matches.",
    highlights: [
      "Manage under Account → Connections → Skills or History ▾ → Skills.",
      "Force a skill with a slash name (for example /phishing-triage).",
      "Skills recommend — they never auto-block or mutate inventory.",
    ],
    links: [{ href: "/docs/skills", label: "Skills docs" }],
  },
  {
    id: "2026-07-13-mcp",
    date: "2026-07-13",
    title: "1.2 — Remote MCP for Lookup",
    summary:
      "Connect any Streamable HTTP MCP client with a Lookup personal API token.",
    highlights: [
      "Authorize under Account → Connections → API & MCP.",
      "Same enrichment and scoring path as the web app.",
      "Plan tiers and daily usage limits still apply.",
    ],
    links: [{ href: "/docs/mcp", label: "Remote MCP docs" }],
  },
  {
    id: "2026-07-12-oauth",
    date: "2026-07-12",
    title: "1.1 — Google and Microsoft sign-in for Lookup",
    summary:
      "Social sign-up and sign-in with plan picker first; verify by email or phone.",
    highlights: [
      "Plan selection before OAuth on signup.",
      "Either email or SMS unlocks the account.",
      "Enterprise IdP stays on Entra — social paths are Lookup-only.",
    ],
    links: [{ href: "/docs#start", label: "Get started" }],
  },
] as const;

/** Newest-first copy of releases (stable order of DOCS_RELEASES). */
export function listDocsReleases(): readonly DocsRelease[] {
  return DOCS_RELEASES;
}

export function formatReleaseDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map((part) => Number(part));
  if (!year || !month || !day) return isoDate;
  const date = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}
