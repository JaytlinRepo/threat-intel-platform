import { describe, expect, it } from "vitest";
import {
  DOCS_RELEASES_PATH,
  formatReleaseDate,
  listDocsReleases,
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
      expect(release.highlights.length).toBeGreaterThan(0);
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

  it("lists 1.5 as a blogger-only News Blog note", () => {
    const release = listDocsReleases().find(
      (entry) => entry.id === "2026-12-24-1-5-blog-on-this-page"
    );
    expect(release?.title).toMatch(/^1\.5/);
    expect(release?.summary).toMatch(/Bloggers/);
    expect(release?.summary).toMatch(/only/);
    expect(release?.highlights.some((line) => /Only bloggers/i.test(line))).toBe(
      true
    );
  });
});
