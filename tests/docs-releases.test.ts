import { describe, expect, it } from "vitest";
import { listReleaseChapters } from "@/lib/docs/release-chapters";
import {
  DOCS_RELEASES_PATH,
  docsReleasePath,
  formatReleaseDate,
  getDocsRelease,
  listDocsReleases,
  releaseHighlights,
} from "@/lib/docs/releases";

describe("docs releases", () => {
  it("exposes the releases path and newest-first notes", () => {
    expect(DOCS_RELEASES_PATH).toBe("/docs/releases");
    const releases = listDocsReleases();
    expect(releases.length).toBeGreaterThan(0);
    expect(releases[0]?.date >= (releases[1]?.date ?? "")).toBe(true);
    for (const release of releases) {
      expect(release.id).toBeTruthy();
      expect(release.title).toBeTruthy();
      expect(release.sections.length).toBeGreaterThan(0);
      expect(releaseHighlights(release).length).toBeGreaterThan(0);
    }
  });

  it("formats release dates in UTC", () => {
    expect(formatReleaseDate("2026-07-14")).toMatch(/Jul/);
    expect(formatReleaseDate("2026-07-14")).toMatch(/14/);
    expect(formatReleaseDate("2026-07-14")).toMatch(/2026/);
  });

  it("numbers releases 1.3 newest through 1.1 oldest", () => {
    expect(listDocsReleases().map((release) => release.title.slice(0, 3))).toEqual([
      "1.3",
      "1.2",
      "1.1",
    ]);
  });

  it("gives each release a shareable path", () => {
    const release = listDocsReleases()[0]!;
    expect(docsReleasePath(release)).toBe(`${DOCS_RELEASES_PATH}/${release.id}`);
    expect(getDocsRelease(release.id)?.title).toBe(release.title);
    expect(getDocsRelease("missing")).toBeUndefined();
  });

  it("lists 1.3 as News Blog On this page plus bulk Lookup", () => {
    const release = listDocsReleases().find(
      (entry) => entry.id === "2026-12-24-1-3-blog-on-this-page"
    );
    expect(release?.title).toMatch(/^1\.3/);
    expect(release?.title).toMatch(/bulk Lookup/i);
    expect(release?.summary).toMatch(/section list/);
    expect(release?.summary).toMatch(/\/api\/lookup\/bulk/);
    expect(releaseHighlights(release!).some((line) => /Only bloggers/i.test(line))).toBe(
      true
    );
    expect(releaseHighlights(release!).some((line) => /not saved/i.test(line))).toBe(true);
    expect(release?.links?.some((link) => link.href === "/docs/mcp#mcp-http-bulk")).toBe(
      true
    );
    expect(getDocsRelease("2026-12-24-1-5-blog-on-this-page")?.id).toBe(release?.id);
  });

  it("combines former 1.2–1.4 into 1.2 and still resolves the old ids", () => {
    const combined = getDocsRelease("2026-07-14-docs-skills-mcp");
    expect(combined?.title).toMatch(/^1\.2/);
    expect(combined?.title).toMatch(/Skills/);
    expect(combined?.title).toMatch(/Remote MCP/);
    expect(getDocsRelease("2026-07-14-skills")?.id).toBe(combined?.id);
    expect(getDocsRelease("2026-07-13-mcp")?.id).toBe(combined?.id);
    expect(releaseHighlights(combined!).some((line) => /Install a skill/i.test(line))).toBe(
      true
    );
    expect(
      releaseHighlights(combined!).some((line) => /Connect a Streamable HTTP/i.test(line))
    ).toBe(true);
  });

  it("separates 1.3 into concept and instruction sections", () => {
    const release = getDocsRelease("2026-12-24-1-3-blog-on-this-page");
    expect(release?.sections.map((section) => section.kind)).toEqual([
      "concept",
      "instruction",
      "concept",
      "concept",
      "instruction",
      "concept",
      "instruction",
      "instruction",
    ]);
    expect(release?.sections.map((section) => section.title)).toContain("Add headings");
    expect(release?.sections.map((section) => section.title)).toContain("Who can use this");
    expect(release?.sections.map((section) => section.title)).toContain("Bulk Lookup");
    expect(release?.sections.map((section) => section.title)).toContain(
      "Look up a list over MCP or HTTP"
    );
  });

  it("attaches product screenshots to the functions in each preview", () => {
    const withImage = (id: string, title: string) =>
      getDocsRelease(id)?.sections.find((section) => section.title === title)?.image;

    expect(withImage("2026-12-24-1-3-blog-on-this-page", "Add headings")?.src).toBe(
      "/docs/releases/news-blog-on-this-page.png"
    );
    expect(
      withImage("2026-12-24-1-3-blog-on-this-page", "Look up a list in Lookup")?.src
    ).toBe("/docs/releases/lookup-upload-list.png");
    expect(
      withImage("2026-12-24-1-3-blog-on-this-page", "Look up a list over MCP or HTTP")
        ?.src
    ).toBe("/docs/releases/mcp-http-bulk.png");
    expect(withImage("2026-07-14-docs-skills-mcp", "Connect a client")?.src).toBe(
      "/docs/releases/mcp-connect.png"
    );
    expect(withImage("2026-07-14-docs-skills-mcp", "Install a skill")?.src).toBe(
      "/docs/releases/skills-guide.png"
    );
    expect(withImage("2026-07-12-oauth", "Sign up with Google or Microsoft")?.src).toBe(
      "/docs/releases/signup-google-microsoft.png"
    );

    for (const release of listDocsReleases()) {
      for (const section of release.sections) {
        if (!section.image) continue;
        expect(section.image.src.startsWith("/docs/releases/")).toBe(true);
        expect(section.image.alt.length).toBeGreaterThan(12);
        expect(section.image.caption.length).toBeGreaterThan(12);
      }
    }
  });

  it("turns section titles into preview anchors", () => {
    const release = getDocsRelease("2026-12-24-1-3-blog-on-this-page");
    expect(release).toBeTruthy();
    const chapters = listReleaseChapters(release!);
    expect(chapters).toEqual([
      { id: "who-can-use-this", text: "Who can use this" },
      { id: "add-headings", text: "Add headings" },
      { id: "how-the-list-is-numbered", text: "How the list is numbered" },
      { id: "how-anchors-are-named", text: "How anchors are named" },
      { id: "link-to-a-section", text: "Link to a section" },
      { id: "bulk-lookup", text: "Bulk Lookup" },
      { id: "look-up-a-list-in-lookup", text: "Look up a list in Lookup" },
      {
        id: "look-up-a-list-over-mcp-or-http",
        text: "Look up a list over MCP or HTTP",
      },
    ]);
  });
});
