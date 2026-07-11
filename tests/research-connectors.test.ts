import { describe, expect, it } from "vitest";
import { RESEARCH_CONNECTORS, findResearchConnector } from "@/lib/agent/connectors/catalog";
import { isUnsafeArticleUrl } from "@/lib/agent/article-link";

describe("research connector catalog", () => {
  it("every connector has a public https endpoint and no leaked user auth", () => {
    for (const c of RESEARCH_CONNECTORS) {
      expect(c.id, "id").toBeTruthy();
      expect(c.name, `${c.id} name`).toBeTruthy();
      expect(c.description, `${c.id} description`).toBeTruthy();
      expect(c.url.startsWith("https://"), `${c.id} https`).toBe(true);
      // Endpoints must be public (not SSRF-risky) since the owner ships them.
      expect(isUnsafeArticleUrl(c.url), `${c.id} public`).toBe(false);
      // Auth is owner-side via env only — never a literal secret in the catalog.
      expect("authSecretValue" in c).toBe(false);
    }
  });

  it("ids are unique", () => {
    const ids = RESEARCH_CONNECTORS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("findResearchConnector resolves by id", () => {
    const first = RESEARCH_CONNECTORS[0];
    if (!first) return;
    expect(findResearchConnector(first.id)?.name).toBe(first.name);
    expect(findResearchConnector("nope-not-real")).toBeUndefined();
  });
});
