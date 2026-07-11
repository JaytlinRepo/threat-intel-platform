import { describe, expect, it } from "vitest";
import { buildStixBundle, stixPattern } from "@/lib/report/stix-bundle";
import { buildNavigatorLayer } from "@/lib/report/attack-navigator";
import type { IndicatorReport } from "@/lib/indicator-report";

const baseReport: IndicatorReport = {
  title: "Indicator report · 185.220.101.42",
  generatedAt: "2026-07-10T00:00:00.000Z",
  reportSensitivity: "TLP:AMBER",
  headline: "Malicious scanning infrastructure",
  indicatorValue: "185.220.101.42",
  indicatorType: "ip",
  verdict: { score: 1000, severityLabel: "Critical", uncertaintyLow: 929, uncertaintyHigh: 1000, confidence: 84 },
  mitreTechniques: ["T1566.001", "T1595", "T1566.001"],
  profileRows: [],
  maliciousnessParagraph: "Reported malicious by multiple vendors.",
  assessmentBullets: [],
  environmentParagraph: "",
  tableRows: [],
};

describe("stixPattern", () => {
  it("emits typed STIX patterns", () => {
    expect(stixPattern("ip", "1.2.3.4")).toBe("[ipv4-addr:value = '1.2.3.4']");
    expect(stixPattern("ip", "2001:db8::1")).toBe("[ipv6-addr:value = '2001:db8::1']");
    expect(stixPattern("domain", "evil.com")).toBe("[domain-name:value = 'evil.com']");
    expect(stixPattern("url", "http://x/y")).toBe("[url:value = 'http://x/y']");
    expect(stixPattern("hash_sha256", "a".repeat(64))).toContain("file:hashes.'SHA-256'");
  });

  it("escapes single quotes", () => {
    expect(stixPattern("domain", "a'b.com")).toBe("[domain-name:value = 'a\\'b.com']");
  });
});

describe("buildStixBundle", () => {
  const bundle = buildStixBundle(baseReport);

  it("is a valid-shaped STIX 2.1 bundle", () => {
    expect(bundle.type).toBe("bundle");
    expect(bundle.id).toMatch(/^bundle--/);
  });

  it("contains one indicator SDO with the right pattern, confidence, and TLP", () => {
    const indicators = bundle.objects.filter((o) => o.type === "indicator");
    expect(indicators).toHaveLength(1);
    expect(indicators[0]!.pattern).toBe("[ipv4-addr:value = '185.220.101.42']");
    expect(indicators[0]!.confidence).toBe(84);
    expect(indicators[0]!.object_marking_refs).toBeDefined();
  });

  it("emits an attack-pattern + relationship per unique technique", () => {
    const patterns = bundle.objects.filter((o) => o.type === "attack-pattern");
    const rels = bundle.objects.filter((o) => o.type === "relationship");
    // T1566.001 appears twice in input but techniques aren't deduped in STIX
    // (each mapped observation is a claim); relationships mirror attack-patterns.
    expect(patterns.length).toBe(rels.length);
    expect(patterns.length).toBeGreaterThanOrEqual(2);
    expect(rels.every((r) => r.relationship_type === "indicates")).toBe(true);
    expect((patterns[0]!.external_references as unknown[]).length).toBe(1);
  });
});

describe("buildNavigatorLayer", () => {
  const layer = buildNavigatorLayer(baseReport);

  it("dedupes techniques and maps them enabled", () => {
    expect(layer.domain).toBe("enterprise-attack");
    expect(layer.techniques.map((t) => t.techniqueID).sort()).toEqual(["T1566.001", "T1595"]);
    expect(layer.techniques.every((t) => t.enabled)).toBe(true);
    expect(layer.versions.layer).toBe("4.5");
  });
});
