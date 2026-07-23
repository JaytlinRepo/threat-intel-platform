import { describe, expect, it } from "vitest";
import {
  formatVerdictGlanceWhy,
  sanitizeClaimSnippet,
} from "@/lib/verdict-glance";
import type { Evidence, Source, Verdict, VerdictFactor } from "@/lib/types";
import { makeVerdict } from "./fixtures";

const sources: Record<string, Source> = {
  src_vt: {
    id: "src_vt",
    name: "VirusTotal",
    category: "vendor",
    reliability: 0.7,
    agreementWith: {},
    independentDimension: "av_aggregator",
    description: "vt",
  },
  src_otx: {
    id: "src_otx",
    name: "AlienVault OTX",
    category: "open_source",
    reliability: 0.55,
    agreementWith: {},
    independentDimension: "community_pulses",
    description: "otx",
  },
  src_abuse: {
    id: "src_abuse",
    name: "AbuseIPDB",
    category: "vendor",
    reliability: 0.78,
    agreementWith: {},
    independentDimension: "community_reports",
    description: "abuse",
  },
};

function factor(over: Partial<VerdictFactor> & Pick<VerdictFactor, "evidenceId" | "sourceId" | "contribution">): VerdictFactor {
  return {
    claimType: "reputation_assertion",
    weight: 1,
    recencyMultiplier: 1,
    explanation: "test",
    ...over,
  };
}

describe("sanitizeClaimSnippet", () => {
  it("drops semicolon-joined pulse title lists", () => {
    const raw =
      "OTX: 3 community pulses · malware: Emotet · ATT&CK: T1071 · Spamhaus DROP; Some Long Pulse Title About C2; Another Pulse";
    const cleaned = sanitizeClaimSnippet(raw);
    expect(cleaned).toContain("3 community pulses");
    expect(cleaned).toContain("malware: Emotet");
    expect(cleaned).not.toContain("Spamhaus DROP");
    expect(cleaned).not.toContain("; ");
  });
});

describe("formatVerdictGlanceWhy", () => {
  it("leads with bucket and top lifts plus one holdback", () => {
    const evidence: Record<string, Evidence> = {
      ev_vt: {
        id: "ev_vt",
        subjectKind: "indicator",
        subjectId: "ind_1",
        claimType: "reputation_assertion",
        claimValue: "VirusTotal: 8 malicious · 0 suspicious · 83 harmless (91 engines)",
        sourceId: "src_vt",
        sourceConfidence: 0.5,
        observedAt: "2026-05-01T00:00:00.000Z",
        assertedAt: "2026-05-01T00:00:00.000Z",
        signal: "supporting",
        isTransitive: false,
        chainOfCustody: [],
      },
      ev_otx: {
        id: "ev_otx",
        subjectKind: "indicator",
        subjectId: "ind_1",
        claimType: "reputation_assertion",
        claimValue:
          "OTX: 3 community pulses · malware: Cobalt Strike · ATT&CK: T1071 · Bad Pulse Name One; Bad Pulse Name Two",
        sourceId: "src_otx",
        sourceConfidence: 0.4,
        observedAt: "2026-05-01T00:00:00.000Z",
        assertedAt: "2026-05-01T00:00:00.000Z",
        signal: "supporting",
        isTransitive: false,
        chainOfCustody: [],
      },
      ev_abuse: {
        id: "ev_abuse",
        subjectKind: "indicator",
        subjectId: "ind_1",
        claimType: "reputation_assertion",
        claimValue: "AbuseIPDB: 0% abuse confidence · 1 report (90d)",
        sourceId: "src_abuse",
        sourceConfidence: 0.6,
        observedAt: "2026-05-01T00:00:00.000Z",
        assertedAt: "2026-05-01T00:00:00.000Z",
        signal: "contradicting",
        isTransitive: false,
        chainOfCustody: [],
      },
    };

    const verdict: Verdict = makeVerdict({
      score: 350,
      decomposition: [
        factor({
          evidenceId: "ev_vt",
          sourceId: "src_vt",
          contribution: 28,
        }),
        factor({
          evidenceId: "ev_otx",
          sourceId: "src_otx",
          contribution: 18,
        }),
        factor({
          evidenceId: "ev_abuse",
          sourceId: "src_abuse",
          contribution: -12,
        }),
      ],
    });

    const glance = formatVerdictGlanceWhy(verdict, sources, evidence);
    expect(glance.bucketLabel).toBe("Medium");
    expect(glance.lifted).toHaveLength(2);
    expect(glance.heldBack?.sourceName).toBe("AbuseIPDB");
    expect(glance.line).toMatch(/^Medium:/);
    expect(glance.line).toContain("VirusTotal 8/91");
    expect(glance.line).toContain("lifted it");
    expect(glance.line).toContain("held it down");
    expect(glance.line).not.toContain("Bad Pulse Name");
    // Sentence may use "; " between lift and holdback — pulse title lists must not appear.
    expect(glance.line).not.toMatch(/Bad Pulse|; Bad/);
  });

  it("omits holdback when every factor is non-negative", () => {
    const verdict = makeVerdict({
      score: 720,
      decomposition: [
        factor({ evidenceId: "a", sourceId: "src_vt", contribution: 40 }),
        factor({ evidenceId: "b", sourceId: "src_otx", contribution: 10 }),
      ],
    });
    const glance = formatVerdictGlanceWhy(verdict, sources);
    expect(glance.heldBack).toBeNull();
    expect(glance.line).toMatch(/lifted it\.$/);
    expect(glance.line).not.toContain("held it down");
  });
});
