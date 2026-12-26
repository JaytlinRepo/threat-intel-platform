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

export type DocsReleaseImage = {
  src: string;
  alt: string;
  caption: string;
};

export type DocsReleaseSection = {
  title: string;
  kind: DocsReleaseSectionKind;
  /** Prose under the heading. Separate paragraphs with a blank line. */
  body?: string;
  /** Numbered steps for instructions, or extra sentences for concepts. */
  items?: string[];
  /** Product screenshot of the function this section describes. */
  image?: DocsReleaseImage;
};

export type DocsRelease = {
  /** Canonical id — used as the shareable path segment. */
  id: string;
  /** Former ids that still resolve to this note. */
  aliases?: readonly string[];
  /** ISO date (YYYY-MM-DD) for display + sorting. */
  date: string;
  title: string;
  summary: string;
  sections: readonly DocsReleaseSection[];
  links?: DocsReleaseLink[];
};

export const DOCS_RELEASES: readonly DocsRelease[] = [
  {
    id: "2026-12-24-1-3-blog-on-this-page",
    aliases: ["2026-12-24-1-5-blog-on-this-page"],
    date: "2026-12-24",
    title: "1.3 — On this page for News Blog, and bulk Lookup",
    summary:
      "Published News posts now carry a section list so a reader can jump without scrolling the whole article. Analyst Lookup can research up to 100 indicators in one run — in the web app, over MCP, or via POST /api/lookup/bulk — without saving that list to history.",
    sections: [
      {
        title: "Who can use this",
        kind: "concept",
        body:
          "On this page is a writer tool for News Blog. Only accounts with the blogger grant see the composer — it is a User flag, not a Role, so Tenant Admin, Lookup, and Developer do not unlock it. Readers of a published post still see the section list. Only bloggers can write the headings that create it.",
      },
      {
        title: "Add headings",
        kind: "instruction",
        body:
          "Two or more sections produce an On this page card with jump links. That turns a long post into a scannable outline, so a reader can go straight to the part they need.",
        items: [
          "In the blog body, add `##` section headings and `###` subheadings (or **Heading** in the toolbar).",
        ],
        image: {
          src: "/docs/releases/news-blog-on-this-page.png",
          alt: "A published News Blog post with an On this page card listing numbered section links",
          caption: "On this page on a published post — numbered sections, subheadings as bullets.",
        },
      },
      {
        title: "How the list is numbered",
        kind: "concept",
        body:
          "Main sections are numbered so the outline matches the order of the post. Subheadings sit under their parent as bullets, which keeps the card short when a section has several parts.",
      },
      {
        title: "How anchors are named",
        kind: "concept",
        body:
          "Each heading gets an id from its text, so What happened becomes `#what-happened`. Duplicate titles get a suffix (`-2`). You cannot set a custom id, and you cannot turn auto-ids off — that keeps in-article links stable and stops two writers from colliding on the same slug.",
      },
      {
        title: "Link to a section",
        kind: "instruction",
        body:
          "In-article links use the same slug, so a reader who follows a hash lands on that heading instead of hunting for it.",
        items: [
          "In the body, use a markdown hash that matches that slug, for example `[FAQ](#faq)`.",
        ],
      },
      {
        title: "Bulk Lookup",
        kind: "concept",
        body:
          "An alert often lands with dozens of IPs, domains, and hashes. Bulk Lookup lets an Analyst (Pro or Max) research up to 100 of them in one run instead of pasting one at a time. Results are not saved — they do not appear in history, and session ids from a bulk run cannot be fetched later — so a one-off list does not clutter the account. Each unique indicator still counts against the same usage meters as a single lookup. Free stays on one indicator at a time in the web app.",
      },
      {
        title: "Look up a list in Lookup",
        kind: "instruction",
        body:
          "Upload or paste when the indicators are already in a file or a ticket, then work the ranked results in Lookup.",
        items: [
          "Open Lookup and choose **Upload list** (search bar or the command palette).",
          "Use a `.txt`, `.csv`, or `.tsv` file, or paste indicators. Maximum is 100 per run.",
        ],
        image: {
          src: "/docs/releases/lookup-upload-list.png",
          alt: "Lookup command palette with Upload list and a search field that accepts a pasted list",
          caption: "Upload list in Lookup — paste or upload up to 100 indicators. Results are not saved.",
        },
      },
      {
        title: "Look up a list over MCP or HTTP",
        kind: "instruction",
        body:
          "The same bulk path is available to an assistant or a script, so you can triage an alert without leaving the ticket or the IDE. Pass an export format on that call if you need a paste for the SIEM — bulk results are not stored for a later fetch.",
        items: [
          "MCP: call `bulk_lookup_indicators` with `values[]`, alert paste, or CSV/list in `text`.",
          "HTTP: `POST /api/lookup/bulk` with the same `pk_live_…` token as MCP.",
          "Pass `exportFormat` (`markdown`, `csv`, or `stix`) on that call if you need a ticket/SIEM paste.",
        ],
        image: {
          src: "/docs/releases/mcp-http-bulk.png",
          alt: "Docs page for HTTP bulk lookup showing POST /api/lookup/bulk with a curl example",
          caption: "POST /api/lookup/bulk — same token as MCP, same 100-indicator cap, results not saved.",
        },
      },
    ],
    links: [
      { href: "/news?category=blog", label: "News Blog" },
      { href: "/news/blog/new", label: "Write a post" },
      { href: "/docs/mcp", label: "Remote MCP" },
      { href: "/docs/mcp#mcp-http-bulk", label: "HTTP bulk" },
    ],
  },
  {
    id: "2026-07-14-docs-skills-mcp",
    aliases: ["2026-07-14-skills", "2026-07-13-mcp"],
    date: "2026-07-14",
    title: "1.2 — Skills, Remote MCP, and Releases",
    summary:
      "Lookup can run from an MCP client, the Investigation assistant can load Skills, and this Releases page is the durable changelog product-update emails can link to.",
    sections: [
      {
        title: "What's in this release",
        kind: "concept",
        body:
          "This is the first remote and assistant surface for Lookup. You can connect a Streamable HTTP MCP client with a personal API token, install Skills the Investigation assistant can load when a question matches, and reread what shipped here — including from a product-update email — without digging through ops history.",
      },
      {
        title: "Connect a client",
        kind: "instruction",
        body:
          "A connected assistant can run the same lookups you run in the web app, which keeps triage in the chat you already have open.",
        items: ["Authorize under **Account → Connections → API & MCP**."],
        image: {
          src: "/docs/releases/mcp-connect.png",
          alt: "Remote MCP docs: connect Lookup to an AI assistant with a Streamable HTTP address and token steps",
          caption: "Remote MCP — Streamable HTTP address plus a personal token, or sign-in for Claude.",
        },
      },
      {
        title: "What you get from MCP",
        kind: "concept",
        body:
          "MCP uses the same enrichment and scoring path as Lookup in the browser, so a verdict in Claude or ChatGPT is not a second, unexplained score. Plan tiers and daily usage limits still apply. Free stays in the web app.",
      },
      {
        title: "Install a skill",
        kind: "instruction",
        body:
          "A skill is a playbook the assistant can load when your question matches, so you do not have to restate the same steps every time.",
        items: [
          "Open **Account → Connections → Skills** (or History ▾ → Skills in Lookup).",
        ],
        image: {
          src: "/docs/releases/skills-guide.png",
          alt: "Skills documentation with install, matching, and what skills are not",
          caption: "Skills — install from Account, match from the assistant, never auto-block.",
        },
      },
      {
        title: "Force a skill",
        kind: "instruction",
        body:
          "Slash names skip matching when you already know which playbook you want.",
        items: [
          "Type a slash name in the assistant, for example `/phishing-triage`.",
        ],
      },
      {
        title: "What skills do not do",
        kind: "concept",
        body:
          "Skills recommend. They never auto-block, submit indicators, or change inventory — the analyst still decides.",
      },
    ],
    links: [
      { href: "/docs/skills", label: "Skills docs" },
      { href: "/docs/mcp", label: "Remote MCP docs" },
    ],
  },
  {
    id: "2026-07-12-oauth",
    date: "2026-07-12",
    title: "1.1 — Google and Microsoft sign-in for Lookup",
    summary:
      "You can create and sign in to a Lookup account with Google or Microsoft, pick a plan first, and verify by email or phone.",
    sections: [
      {
        title: "Sign up with Google or Microsoft",
        kind: "instruction",
        body:
          "Social sign-in is faster than a password when the account is already on Google or Microsoft. You still choose a plan before OAuth, so the trial matches what you intend to use.",
        items: ["Choose a plan before OAuth on signup."],
        image: {
          src: "/docs/releases/signup-google-microsoft.png",
          alt: "Sign up form with Free and Analyst plans and Continue with Google or Microsoft buttons",
          caption: "Signup — pick a plan, then Continue with Google or Microsoft.",
        },
      },
      {
        title: "How verification works",
        kind: "concept",
        body:
          "Either email or SMS unlocks the account, so a failed text does not strand a new user. Enterprise IdP stays on Entra — these social paths are Lookup-only.",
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
  return DOCS_RELEASES.find(
    (release) => release.id === id || release.aliases?.includes(id)
  );
}

export function listDocsReleaseParamIds(): string[] {
  return DOCS_RELEASES.flatMap((release) => [release.id, ...(release.aliases ?? [])]);
}

/** Flattened section copy — search keywords and tests. */
export function releaseHighlights(release: DocsRelease): string[] {
  return release.sections.flatMap((section) => [
    section.title,
    ...(section.body ? [section.body] : []),
    ...(section.items ?? []),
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
