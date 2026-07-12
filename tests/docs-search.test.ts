import { describe, expect, it } from "vitest";
import { DEVELOPER_API_ENDPOINTS } from "@/lib/api/developer-catalog";
import {
  buildDocsSearchIndex,
  searchDocs,
} from "@/lib/docs/search-index";

const INDEX = buildDocsSearchIndex({ endpoints: DEVELOPER_API_ENDPOINTS });

describe("docs search index", () => {
  it("indexes lookup sections and api endpoints", () => {
    expect(INDEX.some((e) => e.id === "lookup-first")).toBe(true);
    expect(INDEX.some((e) => e.id === "api-auth")).toBe(true);
    expect(
      INDEX.some((e) => e.title === "GET /api/v1/indicators")
    ).toBe(true);
  });

  it("finds lookup topics by keyword", () => {
    const results = searchDocs(INDEX, "signup");
    expect(results[0]?.href).toBe("/docs#start");
  });

  it("finds api endpoints by path fragment", () => {
    const results = searchDocs(INDEX, "evidence");
    expect(results.some((r) => r.href.includes("/docs/api"))).toBe(true);
    expect(results.some((r) => r.title.includes("evidence"))).toBe(true);
  });

  it("returns empty for blank query", () => {
    expect(searchDocs(INDEX, "   ")).toEqual([]);
  });

  it("requires all tokens to match", () => {
    const results = searchDocs(INDEX, "threat groups");
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((r) => /threat|group/i.test(`${r.title} ${r.blurb}`))).toBe(
      true
    );
  });
});
