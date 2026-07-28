import { describe, expect, it } from "vitest";
import { buildIndicatorTraits, countryFlagEmoji } from "@/lib/indicator-traits";

describe("indicator traits", () => {
  it("renders flag emoji from ISO country code", () => {
    expect(countryFlagEmoji("RU")).toBe("🇷🇺");
    expect(countryFlagEmoji("US")).toBe("🇺🇸");
  });

  it("merges VirusTotal and AbuseIPDB into deduplicated traits", () => {
    const traits = buildIndicatorTraits({
      indicatorType: "ip",
      virustotalContext: {
        metadata: {
          entityType: "ip_address",
          country: "RU",
          continent: "EU",
          asn: 208677,
          asOwner: "Cloud.ru",
          network: "45.155.204.0/23",
        },
        peers: [],
      },
      abuseipdbContext: {
        abuseConfidenceScore: 0,
        totalReports: 0,
        countryCode: "RU",
        countryName: "Russia",
        domain: "cloud.ru",
        usageType: "Data Center/Web Hosting/Transit",
        categorySummary: [],
        reports: [],
      },
    });

    const labels = traits.map((t) => t.id);
    expect(labels).toContain("country");
    expect(labels).toContain("asn");
    expect(labels).toContain("network");
    expect(labels).toContain("ptr");
    expect(labels).toContain("usage");

    const country = traits.find((t) => t.id === "country");
    expect(country?.countryCode).toBe("RU");
    expect(country?.value).toBe("Russia · RU");

    const asn = traits.find((t) => t.id === "asn");
    expect(asn?.value).toContain("AS208677");
    expect(asn?.value).toContain("Cloud.ru");
  });

  it("surfaces sandbox detonation as a hash trait (verdict, behaviors, family)", () => {
    const traits = buildIndicatorTraits({
      indicatorType: "hash_sha256",
      detonationContext: {
        grade: "malicious",
        verdict: "malicious",
        behaviors: ["payload_drop", "c2", "persistence"],
        families: ["asyncrat"],
        c2IocCount: 1,
        vendorLabel: "Hatching Triage",
      },
    });

    const detonation = traits.find((t) => t.id === "detonation");
    expect(detonation?.value).toBe("Malicious");

    const behaviors = traits.find((t) => t.id === "detonation-behaviors");
    expect(behaviors?.value).toBe("dropped payload · C2 · persistence");

    const family = traits.find((t) => t.id === "detonation-family");
    expect(family?.value).toBe("asyncrat");
  });

  it("renders VirusTotal file-report traits for hashes (type, threat label, signature)", () => {
    const traits = buildIndicatorTraits({
      indicatorType: "hash_sha256",
      virustotalContext: {
        metadata: {
          entityType: "file",
          typeDescription: "Win32 EXE",
          threatLabel: "trojan.asyncrat/msil",
          signatureVerified: true,
          signerName: "Acme Corp",
        },
        peers: [],
      },
    });

    expect(traits.find((t) => t.id === "file-type")?.value).toBe("Win32 EXE");
    expect(traits.find((t) => t.id === "threat-label")?.value).toBe("trojan.asyncrat/msil");
    expect(traits.find((t) => t.id === "signature")?.value).toBe("Acme Corp");
  });

  it("surfaces VirusTotal popular_threat_name as a hash Family trait", () => {
    const traits = buildIndicatorTraits({
      indicatorType: "hash_sha256",
      virustotalContext: {
        metadata: {
          entityType: "file",
          threatLabel: "trojan.asyncrat/msil",
          malwareFamily: "asyncrat",
        },
        peers: [],
      },
    });
    const family = traits.find((t) => t.id === "malware-family");
    expect(family?.label).toBe("Family");
    expect(family?.value).toBe("asyncrat");
  });

  it("suppresses the VT Family trait when a sandbox detonation family is present", () => {
    const traits = buildIndicatorTraits({
      indicatorType: "hash_sha256",
      virustotalContext: {
        metadata: { entityType: "file", malwareFamily: "asyncrat" },
        peers: [],
      },
      detonationContext: {
        grade: "malicious",
        verdict: "malicious",
        behaviors: ["c2"],
        families: ["asyncrat"],
        c2IocCount: 1,
        vendorLabel: "Hatching Triage",
      },
    });
    expect(traits.some((t) => t.id === "malware-family")).toBe(false);
    expect(traits.find((t) => t.id === "detonation-family")?.value).toBe("asyncrat");
  });

  it("does not render the VT Family trait for non-hash indicators", () => {
    const traits = buildIndicatorTraits({
      indicatorType: "ip",
      virustotalContext: {
        metadata: { entityType: "file", malwareFamily: "asyncrat" },
        peers: [],
      },
    });
    expect(traits.some((t) => t.id === "malware-family")).toBe(false);
  });

  it("omits the signature trait when the file is not validly signed", () => {
    const traits = buildIndicatorTraits({
      indicatorType: "hash_sha256",
      virustotalContext: {
        metadata: { entityType: "file", typeDescription: "Win32 EXE" },
        peers: [],
      },
    });
    expect(traits.some((t) => t.id === "signature")).toBe(false);
    expect(traits.find((t) => t.id === "file-type")?.value).toBe("Win32 EXE");
  });

  it("does not render file-report traits for non-hash indicators", () => {
    const traits = buildIndicatorTraits({
      indicatorType: "ip",
      virustotalContext: {
        metadata: {
          entityType: "file",
          typeDescription: "Win32 EXE",
          threatLabel: "trojan.asyncrat/msil",
        },
        peers: [],
      },
    });
    expect(traits.some((t) => t.id === "file-type" || t.id === "threat-label")).toBe(false);
  });

  it("does not render detonation traits for non-hash indicators", () => {
    const traits = buildIndicatorTraits({
      indicatorType: "ip",
      detonationContext: {
        grade: "malicious",
        verdict: "malicious",
        behaviors: ["c2"],
        families: [],
        c2IocCount: 1,
        vendorLabel: "Hatching Triage",
      },
    });
    expect(traits.some((t) => t.id.startsWith("detonation"))).toBe(false);
  });

  it("parses traits from VirusTotal metadata summary when structured metadata is absent", () => {
    const traits = buildIndicatorTraits({
      indicatorType: "ip",
      virustotalContext: {
        metadataSummary:
          "RU (EU) · AS208677 Cloud.ru · 45.155.204.0/23 · community score 0",
        peers: [],
      },
      abuseipdbContext: null,
    });

    expect(traits.some((t) => t.id === "country" && t.countryCode === "RU")).toBe(true);
    expect(traits.find((t) => t.id === "country")?.value).toBe("Russia · RU");
    expect(traits.some((t) => t.id === "asn")).toBe(true);
    expect(traits.some((t) => t.id === "network")).toBe(true);
  });
});
