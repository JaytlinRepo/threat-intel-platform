import { describe, expect, it } from "vitest";
import {
  CORPUS_FRESHNESS_TTL_MS,
  corporaForEnrichmentKind,
  isCorpusBackedEnrichmentKind,
} from "@/lib/platform-corpus/types";

describe("platform corpus taxonomy", () => {
  it("marks Class A enrichment kinds", () => {
    expect(isCorpusBackedEnrichmentKind("abuse_ch")).toBe(true);
    expect(isCorpusBackedEnrichmentKind("openphish")).toBe(true);
    expect(isCorpusBackedEnrichmentKind("tor_exit")).toBe(true);
    expect(isCorpusBackedEnrichmentKind("virustotal")).toBe(false);
    expect(isCorpusBackedEnrichmentKind("abuseipdb")).toBe(false);
  });

  it("maps enrichment kinds to the right corpora per indicator type", () => {
    expect(corporaForEnrichmentKind("abuse_ch", "ip")).toEqual(["feodo", "threatfox"]);
    expect(corporaForEnrichmentKind("abuse_ch", "url")).toEqual(["urlhaus", "threatfox"]);
    expect(corporaForEnrichmentKind("abuse_ch", "hash_sha256")).toEqual([
      "malwarebazaar",
      "threatfox",
    ]);
    expect(corporaForEnrichmentKind("openphish", "domain")).toEqual(["openphish"]);
    expect(corporaForEnrichmentKind("tor_exit", "ip")).toEqual(["tor_exit"]);
    expect(corporaForEnrichmentKind("tor_exit", "domain")).toEqual([]);
  });

  it("keeps freshness TTLs in a multi-hour band", () => {
    for (const ttl of Object.values(CORPUS_FRESHNESS_TTL_MS)) {
      expect(ttl).toBeGreaterThanOrEqual(6 * 60 * 60 * 1000);
      expect(ttl).toBeLessThanOrEqual(24 * 60 * 60 * 1000);
    }
  });
});
