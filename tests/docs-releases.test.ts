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

  it("numbers releases 1.5 newest through 1.1 oldest", () => {
    expect(listDocsReleases().map((release) => release.title.slice(0, 3))).toEqual([
      "1.5",
      "1.4",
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

  it("lists 1.5 as a blogger-only News Blog note", () => {
    const release = listDocsReleases().find(
      (entry) => entry.id === "2026-12-24-1-5-blog-on-this-page"
    );
    expect(release?.title).toMatch(/^1\.5/);
    expect(release?.summary).toMatch(/Bloggers/);
    expect(release?.summary).toMatch(/only/);
    expect(releaseHighlights(release!).some((line) => /Only bloggers/i.test(line))).toBe(
      true
    );
  });

  it("separates 1.5 into concept and instruction sections", () => {
    const release = getDocsRelease("2026-12-24-1-5-blog-on-this-page");
    expect(release?.sections.map((section) => section.kind)).toEqual([
      "concept",
      "instruction",
      "concept",
      "concept",
      "instruction",
    ]);
    expect(release?.sections.map((section) => section.title)).toContain("Add headings");
    expect(release?.sections.map((section) => section.title)).toContain("Who can use this");
  });

  it("turns section titles into preview anchors", () => {
    const release = getDocsRelease("2026-12-24-1-5-blog-on-this-page");
    expect(release).toBeTruthy();
    const chapters = listReleaseChapters(release!);
    expect(chapters).toEqual([
      { id: "who-can-use-this", text: "Who can use this" },
      { id: "add-headings", text: "Add headings" },
      { id: "how-the-list-is-numbered", text: "How the list is numbered" },
      { id: "how-anchors-are-named", text: "How anchors are named" },
      { id: "link-to-a-section", text: "Link to a section" },
    ]);
  });
});
