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
});
