import { describe, it, expect } from "vitest";
import {
  stampDetonationSummary,
  parseDetonationBehaviors,
  detonationGrade,
  detonationEvidenceGrade,
} from "@/lib/scoring-detonation";
import { makeEvidence } from "./fixtures";

// The shared detonation contract: the WRITER (connector) stamps a canonical tail
// into the claim summary and the READER (scorer) parses it back. These tests pin
// that round-trip and the band mapping so writer and reader never drift.

describe("scoring-detonation — stamp/parse round-trip", () => {
  it("round-trips a malicious detonation with behaviors, C2 config and families", () => {
    const summary = stampDetonationSummary({
      vendorLabel: "Hatching Triage",
      verdict: "malicious",
      behaviors: ["payload_drop", "c2", "persistence"],
      families: ["asyncrat"],
      c2IocCount: 2,
      score: 10,
      signatureCount: 6,
      techniques: ["T1059.001"],
    });
    // Human portion stays readable.
    expect(summary).toContain("sandbox detonation");
    expect(summary).toContain("malicious");
    expect(summary).toContain("asyncrat");

    const parsed = parseDetonationBehaviors(summary);
    expect(parsed).not.toBeNull();
    expect(parsed!.verdict).toBe("malicious");
    expect(parsed!.behaviors).toEqual(["payload_drop", "c2", "persistence"]);
    expect(parsed!.c2IocCount).toBe(2);
    expect(parsed!.families).toContain("asyncrat");
  });

  it("returns null for a claim without the detonation tail (cheap ignore path)", () => {
    expect(parseDetonationBehaviors("VirusTotal: 45 malicious (63 engines)")).toBeNull();
    expect(parseDetonationBehaviors("")).toBeNull();
  });

  it("drops unknown behavior tokens but keeps the valid ones", () => {
    const parsed = parseDetonationBehaviors("x [[det v=malicious beh=c2,made_up,persistence]]");
    expect(parsed!.behaviors).toEqual(["c2", "persistence"]);
  });
});

describe("scoring-detonation — evidence grade mapping", () => {
  it("malicious + ≥2 behaviors → malicious (one corroborating dimension)", () => {
    expect(
      detonationGrade({ verdict: "malicious", behaviors: ["c2", "persistence"], c2IocCount: 0, families: [] })
    ).toBe("malicious");
  });

  it("malicious + extracted C2 config → malicious (even with no behavior)", () => {
    expect(
      detonationGrade({ verdict: "malicious", behaviors: [], c2IocCount: 1, families: [] })
    ).toBe("malicious");
  });

  it("malicious + single behavior → malicious", () => {
    expect(
      detonationGrade({ verdict: "malicious", behaviors: ["persistence"], c2IocCount: 0, families: [] })
    ).toBe("malicious");
  });

  it("malicious verdict but NO behavior / NO C2 (evasion-shaped) → no grade", () => {
    // A named family alone does NOT corroborate a floor — attribution ≠ observed
    // malicious execution. Evasion drops to no floor.
    expect(
      detonationGrade({ verdict: "malicious", behaviors: [], c2IocCount: 0, families: ["emotet"] })
    ).toBeNull();
    expect(
      detonationGrade({ verdict: "malicious", behaviors: [], c2IocCount: 0, families: [] })
    ).toBeNull();
  });

  it("suspicious → suspicious; clean → no grade", () => {
    expect(
      detonationGrade({ verdict: "suspicious", behaviors: [], c2IocCount: 0, families: [] })
    ).toBe("suspicious");
    expect(
      detonationGrade({ verdict: "clean", behaviors: [], c2IocCount: 0, families: [] })
    ).toBeNull();
  });
});

describe("scoring-detonation — strongest grade across evidence", () => {
  const detEv = (signal: "supporting" | "neutral", summary: string) =>
    makeEvidence({
      id: `ev_${Math.random()}`,
      subjectId: "ind",
      sourceId: "src_triage",
      claimType: "sandbox_detonation",
      claimValue: summary,
      signal,
    });

  it("only hashes are detonatable — never grades an IP", () => {
    const summary = stampDetonationSummary({
      vendorLabel: "v",
      verdict: "malicious",
      behaviors: ["c2", "persistence"],
      families: [],
      c2IocCount: 1,
    });
    expect(detonationEvidenceGrade("ip", [detEv("supporting", summary)])).toBeNull();
    expect(detonationEvidenceGrade("hash_sha256", [detEv("supporting", summary)])).toBe(
      "malicious"
    );
  });

  it("ignores neutral (clean) detonations — descriptive, never a grade", () => {
    const clean = stampDetonationSummary({
      vendorLabel: "v",
      verdict: "clean",
      behaviors: [],
      families: [],
      c2IocCount: 0,
    });
    expect(detonationEvidenceGrade("hash_sha256", [detEv("neutral", clean)])).toBeNull();
  });

  it("takes the strongest grade when multiple detonations disagree", () => {
    const sus = stampDetonationSummary({ vendorLabel: "v", verdict: "suspicious", behaviors: [], families: [], c2IocCount: 0 });
    const mal = stampDetonationSummary({ vendorLabel: "v", verdict: "malicious", behaviors: ["c2", "injection"], families: [], c2IocCount: 0 });
    expect(
      detonationEvidenceGrade("hash_md5", [detEv("supporting", sus), detEv("supporting", mal)])
    ).toBe("malicious");
  });
});
