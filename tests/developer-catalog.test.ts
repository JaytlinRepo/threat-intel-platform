import { describe, expect, it } from "vitest";
import { DEVELOPER_API_EXAMPLES } from "@/lib/api/developer-api-examples";
import { DEVELOPER_API_ENDPOINTS } from "@/lib/api/developer-catalog";

describe("developer API catalog", () => {
  it("documents the core data endpoints", () => {
    const paths = DEVELOPER_API_ENDPOINTS.map((e) => `${e.method} ${e.path}`);
    expect(paths).toContain("GET /api/v1/indicators");
    expect(paths).toContain("GET /api/v1/evidence");
    expect(paths).toContain("GET /api/v1/cases");
    expect(paths).toContain("GET /api/v1/dispositions");
    expect(paths).toContain("GET /api/v1/sources");
    expect(paths).toContain("GET /api/v1/threat-groups");
    expect(paths).toContain("GET /api/v1/campaigns");
    expect(paths).toContain("PATCH /api/v1/indicators/:id");
    expect(paths).toContain("DELETE /api/v1/indicators/:id");
    expect(paths).toContain("DELETE /api/v1/cases/:id");
    expect(paths).toContain("PATCH /api/v1/threat-groups/:id");
    expect(paths).toContain("PATCH /api/v1/campaigns/:id");
    expect(paths).toContain("DELETE /api/v1/campaigns/:id");
    expect(paths).toContain("GET /api/v1/audit");
  });

  it("uses unique method+path pairs", () => {
    const keys = DEVELOPER_API_ENDPOINTS.map((e) => `${e.method}:${e.path}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("has a mock example for every catalog endpoint", () => {
    const catalogKeys = new Set(
      DEVELOPER_API_ENDPOINTS.map((e) => `${e.method}:${e.path}`)
    );
    const exampleKeys = new Set(
      DEVELOPER_API_EXAMPLES.map((e) => `${e.method}:${e.path}`)
    );
    expect(exampleKeys).toEqual(catalogKeys);
  });

  it("includes a Python requests snippet and response body on every example", () => {
    for (const example of DEVELOPER_API_EXAMPLES) {
      expect(example.python).toContain("import requests");
      expect(example.python).toContain("Bearer");
      // The snippet must reference the endpoint. Split on the :id placeholder so
      // mid-path params (e.g. /verdicts/:id/outcome) check both segments rather
      // than a broken double-slash target.
      for (const segment of example.path.split(":id")) {
        if (segment) expect(example.python).toContain(segment);
      }
      expect(example.responseBody).toBeTruthy();
      expect(example.responseStatus).toBeGreaterThanOrEqual(200);
    }
  });
});
