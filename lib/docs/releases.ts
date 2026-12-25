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

export type DocsReleaseSectionKind = "concept" | "instruction";

export type DocsReleaseSection = {
  title: string;
  kind: DocsReleaseSectionKind;
  /** Optional context under the heading, before the list. */
  body?: string;
  items: string[];
};

export type DocsRelease = {
  /** Stable id — used as the shareable path segment. */
  id: string;
  /** ISO date (YYYY-MM-DD) for display + sorting. */
  date: string;
  title: string;
  summary: string;
  sections: readonly DocsReleaseSection[];
  links?: DocsReleaseLink[];
};

export const DOCS_RELEASES: readonly DocsRelease[] = [
  {
    id: "2026-12-24-1-5-blog-on-this-page",
    date: "2026-12-24",
    title: "1.5 — On this page for News Blog",
    summary:
      "Bloggers get an automatic section list on published posts. These write tools are for News Blog writers only — Lookup, tenant Admin, and Developer accounts do not get them unless they also have the blogger grant.",
    sections: [
      {
        title: "Who can use this",
        kind: "concept",
        items: [
          "Only bloggers can use this. The grant is the News Blog write flag, not a Role.",
          "Tenant Admin does not unlock the composer.",
          "Readers of a published post still see On this page. Only bloggers can write the headings that create it.",
        ],
      },
      {
        title: "Add headings",
        kind: "instruction",
        body: "Two or more sections produce an On this page card with jump links.",
        items: [
          "In the blog body, add `##` section headings and `###` subheadings (or **Heading** in the toolbar).",
        ],
      },
      {
        title: "How the list is numbered",
        kind: "concept",
        items: [
          "Main sections are numbered.",
          "Subheadings nest under their section with bullets.",
        ],
      },
      {
        title: "How anchors are named",
        kind: "concept",
        items: [
          "Anchor ids come from the heading text — What happened becomes `#what-happened`.",
          "Duplicate titles get a suffix (`-2`).",
          "You cannot set a custom id, and you cannot turn auto-ids off.",
        ],
      },
      {
        title: "Link to a section",
        kind: "instruction",
        items: [
          "In the body, use a markdown hash that matches that slug, for example `[FAQ](#faq)`.",
        ],
      },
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
    sections: [
      {
        title: "What's in this release",
        kind: "concept",
        items: [
          "**Skills guide** — install playbooks, slash matching, and recommend-only limits.",
          "**Remote MCP** as its own docs tab (same pattern as API v1).",
          "**Releases** tab — changelog product-update emails can link to.",
        ],
      },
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
    sections: [
      {
        title: "Install a skill",
        kind: "instruction",
        items: [
          "Open **Account → Connections → Skills** (or History ▾ → Skills in Lookup).",
        ],
      },
      {
        title: "Force a skill",
        kind: "instruction",
        items: [
          "Type a slash name in the assistant, for example `/phishing-triage`.",
        ],
      },
      {
        title: "What skills do not do",
        kind: "concept",
        items: [
          "Skills recommend — they never auto-block or mutate inventory.",
        ],
      },
    ],
    links: [{ href: "/docs/skills", label: "Skills docs" }],
  },
  {
    id: "2026-07-13-mcp",
    date: "2026-07-13",
    title: "1.2 — Remote MCP for Lookup",
    summary:
      "Connect any Streamable HTTP MCP client with a Lookup personal API token.",
    sections: [
      {
        title: "Connect a client",
        kind: "instruction",
        items: ["Authorize under **Account → Connections → API & MCP**."],
      },
      {
        title: "What you get",
        kind: "concept",
        items: [
          "Same enrichment and scoring path as the web app.",
          "Plan tiers and daily usage limits still apply.",
        ],
      },
    ],
    links: [{ href: "/docs/mcp", label: "Remote MCP docs" }],
  },
  {
    id: "2026-07-12-oauth",
    date: "2026-07-12",
    title: "1.1 — Google and Microsoft sign-in for Lookup",
    summary:
      "Social sign-up and sign-in with plan picker first; verify by email or phone.",
    sections: [
      {
        title: "Sign up with Google or Microsoft",
        kind: "instruction",
        items: ["Choose a plan before OAuth on signup."],
      },
      {
        title: "How verification works",
        kind: "concept",
        items: [
          "Either email or SMS unlocks the account.",
          "Enterprise IdP stays on Entra — social paths are Lookup-only.",
        ],
      },
    ],
    links: [{ href: "/docs#start", label: "Get started" }],
  },
];

/** Newest-first copy of releases (stable order of DOCS_RELEASES). */
export function listDocsReleases(): readonly DocsRelease[] {
  return DOCS_RELEASES;
}

export function docsReleasePath(release: Pick<DocsRelease, "id">): string {
  return `${DOCS_RELEASES_PATH}/${release.id}`;
}

export function getDocsRelease(id: string): DocsRelease | undefined {
  if (!id) return undefined;
  return DOCS_RELEASES.find((release) => release.id === id);
}

/** Flattened section copy — search keywords and tests. */
export function releaseHighlights(release: DocsRelease): string[] {
  return release.sections.flatMap((section) => [
    section.title,
    ...(section.body ? [section.body] : []),
    ...section.items,
  ]);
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
