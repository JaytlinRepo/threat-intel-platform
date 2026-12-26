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
    expect(results.some((r) => r.href === "/docs#start")).toBe(true);
  });

  it("finds api endpoints by path fragment", () => {
    const results = searchDocs(INDEX, "evidence");
    expect(results.some((r) => r.href.includes("/docs/api"))).toBe(true);
    expect(results.some((r) => r.title.includes("evidence"))).toBe(true);
  });

  it("returns empty for blank query", () => {
    expect(searchDocs(INDEX, "   ")).toEqual([]);
  });

  it("indexes lookup MCP topics", () => {
    expect(INDEX.some((e) => e.id === "mcp-overview")).toBe(true);
    expect(INDEX.some((e) => e.id === "mcp-http-bulk")).toBe(true);
    const results = searchDocs(INDEX, "lookup_indicator");
    expect(results.some((r) => r.href.startsWith("/docs/mcp"))).toBe(true);
    const bulk = searchDocs(INDEX, "/api/lookup/bulk");
    expect(bulk.some((r) => r.href === "/docs/mcp#mcp-http-bulk")).toBe(true);
  });

  it("indexes Skills topics", () => {
    expect(INDEX.some((e) => e.id === "skills-overview")).toBe(true);
    expect(INDEX.some((e) => e.id === "skills-match")).toBe(true);
    const results = searchDocs(INDEX, "phishing-triage");
    expect(results.some((r) => r.href.startsWith("/docs/skills"))).toBe(true);
  });

  it("indexes Releases topics", () => {
    expect(INDEX.some((e) => e.id === "releases-index")).toBe(true);
    const results = searchDocs(INDEX, "changelog");
    expect(results.some((r) => r.href.startsWith("/docs/releases"))).toBe(true);
    const note = INDEX.find((e) => e.id === "release-2026-12-24-1-3-blog-on-this-page");
    expect(note?.href).toBe("/docs/releases/2026-12-24-1-3-blog-on-this-page");
  });

  it("indexes the News hub", () => {
    expect(INDEX.some((e) => e.id === "news-index")).toBe(true);
    const results = searchDocs(INDEX, "product news");
    expect(results.some((r) => r.href === "/news")).toBe(true);
  });
});
