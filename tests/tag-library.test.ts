import { describe, expect, it } from "vitest";
import {
  activeTagToken,
  buildTagLibrary,
  explainTag,
  hasTagExplanation,
  OPEN_SOURCE_TAG_LIBRARY,
  predictTags,
  tenantTagsFromIndicators,
} from "@/lib/tag-library";
import { makeIndicator } from "./fixtures";

describe("tag-library", () => {
  it("seeds open-source aligned tags", () => {
    expect(OPEN_SOURCE_TAG_LIBRARY.length).toBeGreaterThan(20);
    expect(OPEN_SOURCE_TAG_LIBRARY.some((t) => t.tag === "apt29" && t.origin === "misp")).toBe(
      true
    );
    expect(OPEN_SOURCE_TAG_LIBRARY.some((t) => t.tag === "ransomware")).toBe(true);
  });

  it("merges tenant tags ahead of duplicates in the library", () => {
    const indicators = [
      makeIndicator({ id: "a", tags: ["custom-campaign", "apt29"] }),
      makeIndicator({ id: "b", tags: ["custom-campaign"] }),
    ];
    const tenant = tenantTagsFromIndicators(indicators);
    expect(tenant).toHaveLength(2);
    expect(tenant.every((t) => t.origin === "tenant")).toBe(true);

    const library = buildTagLibrary(indicators);
    const custom = library.find((t) => t.tag === "custom-campaign");
    expect(custom?.origin).toBe("tenant");
    const apt29 = library.find((t) => t.tag === "apt29");
    expect(apt29?.origin).toBe("tenant");
    expect(apt29?.description).toMatch(/Cozy Bear/i);
  });

  it("explains curated tags including internet-noise", () => {
    const noise = explainTag("internet-noise");
    expect(noise.origin).toBe("greynoise");
    expect(noise.description).toMatch(/GreyNoise/i);
    expect(noise.referenceUrl).toBeTruthy();

    const phishing = explainTag("Phishing");
    expect(phishing.tag).toBe("phishing");
    expect(phishing.referenceLabel).toMatch(/T1566/);
  });

  it("explains seed and enrichment tags that previously lacked copy", () => {
    expect(explainTag("riot").description).toMatch(/business service/i);
    expect(explainTag("cobalt-strike").description).toMatch(/C2/i);
    expect(explainTag("tlp:amber").tag).toBe("tlp-amber");
    expect(explainTag("tlp:amber").description).toMatch(/Amber/i);
    expect(explainTag("rf:very-critical").description).toMatch(/Recorded Future/i);
    expect(explainTag("actor:APT29").description).toMatch(/APT29/i);
  });

  it("resolves common aliases to canonical glossary copy", () => {
    const phish = explainTag("phish");
    expect(phish.description).toMatch(/Social-engineering|phishing/i);
    expect(explainTag("scanner").description).toMatch(/scanning|probing/i);
  });

  it("explains AbuseIPDB and OTX enrichment tags from vendor taxonomy", () => {
    expect(explainTag("port-scan").origin).toBe("abuseipdb");
    expect(explainTag("port-scan").description).toMatch(/port scan/i);
    expect(explainTag("web-app-attack").origin).toBe("abuseipdb");
    expect(explainTag("web-app-attack").referenceUrl).toBeUndefined();
    expect(explainTag("fixed-line-isp").description).toMatch(/ISP/i);
    expect(explainTag("Blocklist").origin).toBe("otx");
    expect(explainTag("honeypot").description).toMatch(/honeypot/i);
  });

  it("ships official MITRE ATT&CK technique entries for DB seed", async () => {
    const { default: mitre } = await import("@/lib/tag-glossary/mitre-attack-entries.json");
    expect(mitre.length).toBeGreaterThan(600);
    const t1566 = mitre.find((e) => e.tag === "t1566");
    expect(t1566?.origin).toBe("mitre");
    expect(t1566?.description).toMatch(/phishing/i);
    expect(t1566?.referenceUrl).toContain("attack.mitre.org");
    expect(mitre.some((e) => e.tag === "reconnaissance" && e.category === "tactic")).toBe(
      true
    );
  });

  it("explains curated threat-actor glossary entries", () => {
    expect(explainTag("Sandworm").category).toBe("threat-actor");
    expect(explainTag("Sandworm").description).toMatch(/NotPetya|GRU/i);
    expect(explainTag("APT41").description).toMatch(/Double Dragon|Wicked Panda/i);
    expect(explainTag("scattered-spider").description).toMatch(/social engineering/i);
    expect(hasTagExplanation("mustang-panda")).toBe(true);
  });

  it("resolves threat-actor aliases to canonical glossary copy", () => {
    // explainTag keeps the queried slug as `.tag` but resolves the alias to the
    // canonical entry's copy, so assert on the description it folds onto.
    expect(explainTag("Fancy Bear").description).toMatch(/Fancy Bear|Forest Blizzard/i);
    expect(explainTag("Cl0p").description).toMatch(/MOVEit|TA505/i);
    expect(explainTag("Wicked Panda").description).toMatch(/Double Dragon|Wicked Panda/i);
    expect(explainTag("Octo Tempest").description).toMatch(/social engineering|SIM/i);
  });

  it("falls back for unknown tenant tags", () => {
    const custom = explainTag("my-custom-campaign");
    expect(custom.origin).toBe("tenant");
    expect(custom.description).toMatch(/No shared taxonomy definition/i);
  });

  it("reports whether a tag has a glossary explanation", () => {
    expect(hasTagExplanation("port-scan")).toBe(true);
    expect(hasTagExplanation("internet-noise")).toBe(true);
    expect(hasTagExplanation("T1566.001")).toBe(true);
    expect(hasTagExplanation("my-custom-campaign")).toBe(false);
  });

  it("predicts prefix matches for the active token", () => {
    const library = buildTagLibrary();
    const hits = predictTags("co", { library, exclude: [], limit: 8 });
    expect(hits.some((h) => h.tag === "command-and-control")).toBe(true);
  });

  it("uses the last token when input is comma-separated", () => {
    expect(activeTagToken("apt29, bea")).toBe("bea");
    const library = buildTagLibrary();
    const hits = predictTags("apt29, bea", { library, exclude: ["apt29"] });
    expect(hits[0]?.tag).toBe("beacon");
  });

  it("excludes tags already on the indicator", () => {
    const library = buildTagLibrary();
    const hits = predictTags("apt", {
      library,
      exclude: ["apt29"],
    });
    expect(hits.every((h) => h.tag !== "apt29")).toBe(true);
  });

  it("returns empty predictions for blank input", () => {
    expect(predictTags("", { library: buildTagLibrary() })).toEqual([]);
    expect(predictTags("   ", { library: buildTagLibrary() })).toEqual([]);
  });
});
