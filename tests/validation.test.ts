// Three-layer submission validation (§6.2). Schema rejects malformed input;
// content quality flags lazy narrative; completeness gap detection asks
// targeted follow-up questions. None of this short-circuits on role.

import { describe, it, expect } from "vitest";
import {
  canProceed,
  detectGaps,
  matchesType,
  validateContent,
  validateSchema,
} from "@/lib/validation";
import type { SubmissionDraft } from "@/lib/types";

function draft(over: Partial<SubmissionDraft> = {}): SubmissionDraft {
  return {
    indicatorType: "ip",
    value: "203.0.113.10",
    sourceOfObservation: "siem_alert",
    contextOfObservation:
      "Observed beaconing from a finance workstation to this IP via the Sentinel KQL alert this morning. Matches the recent NOBELIUM campaign infrastructure described in the Mandiant report.",
    activityTags: ["C2 / beaconing"],
    corroboratingEvidence: "sentinel-incident-id: 4711",
    sensitivity: "TLP:AMBER",
    ...over,
  };
}

describe("Layer 1 · schema validation", () => {
  it("passes a well-formed draft", () => {
    const findings = validateSchema(draft());
    expect(findings.filter((f) => f.severity === "block")).toEqual([]);
  });

  it("blocks an empty indicator value", () => {
    const findings = validateSchema(draft({ value: "" }));
    expect(findings.some((f) => f.severity === "block")).toBe(true);
  });

  it("blocks an IP value that isn't an IP", () => {
    const findings = validateSchema(draft({ indicatorType: "ip", value: "not-an-ip" }));
    expect(findings.some((f) => f.severity === "block")).toBe(true);
  });

  it("validates the indicator format via matchesType()", () => {
    expect(matchesType("ip", "203.0.113.10")).toBe(true);
    // Loose check — three-octet input fails the (\d.){3}\d shape
    expect(matchesType("ip", "1.2.3")).toBe(false);
    expect(matchesType("ip", "not-an-ip")).toBe(false);
    expect(matchesType("domain", "evil.example.com")).toBe(true);
    expect(matchesType("domain", "no-tld")).toBe(false);
    expect(matchesType("hash_sha256", "a".repeat(64))).toBe(true);
    expect(matchesType("hash_sha256", "tooshort")).toBe(false);
    expect(matchesType("hash_md5", "b".repeat(32))).toBe(true);
    expect(matchesType("url", "https://evil.example.com/path")).toBe(true);
    expect(matchesType("url", "evil.example.com")).toBe(false);
    expect(matchesType("email", "user@example.com")).toBe(true);
  });
});

describe("Layer 2 · content quality", () => {
  it("flags placeholder narratives (tbd / n/a / etc.)", () => {
    const findings = validateContent(draft({ contextOfObservation: "TBD" }));
    expect(findings.some((f) => f.code === "context_placeholder")).toBe(true);
  });

  it("flags too-short narratives", () => {
    const findings = validateContent(draft({ contextOfObservation: "saw it" }));
    expect(findings.some((f) => f.code === "context_too_short")).toBe(true);
  });

  it("flags low-entropy filler", () => {
    const findings = validateContent(
      draft({ contextOfObservation: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" })
    );
    expect(findings.some((f) => f.code === "context_low_entropy")).toBe(true);
  });

  it("hints when narrative omits 'where' cues", () => {
    const findings = validateContent(
      draft({
        contextOfObservation:
          "This is associated with NOBELIUM and matches their typical infrastructure overlap patterns we've tracked.",
      })
    );
    expect(findings.some((f) => f.code === "context_missing_where")).toBe(true);
  });

  it("recommends corroborating evidence when omitted", () => {
    const findings = validateContent(draft({ corroboratingEvidence: "" }));
    expect(findings.some((f) => f.code === "corr_missing")).toBe(true);
  });
});

describe("Layer 3 · completeness gap detection", () => {
  it("returns at least one gap for an IP submission", () => {
    const gaps = detectGaps(draft());
    expect(gaps.length).toBeGreaterThan(0);
  });

  it("each gap carries a question string", () => {
    const gaps = detectGaps(draft());
    for (const g of gaps) {
      expect(typeof g.question).toBe("string");
      expect(g.question.length).toBeGreaterThan(5);
    }
  });
});

describe("canProceed()", () => {
  it("allows submission when no blockers fire", () => {
    expect(canProceed([])).toBe(true);
  });

  it("denies submission when any blocker is present", () => {
    expect(
      canProceed([
        {
          layer: 1,
          severity: "block",
          code: "value_missing",
          message: "",
          overridable: false,
        },
      ])
    ).toBe(false);
  });

  it("allows submission when only warnings + infos are present", () => {
    expect(
      canProceed([
        {
          layer: 2,
          severity: "warn",
          field: "contextOfObservation",
          code: "context_too_short",
          message: "",
          overridable: true,
        },
        {
          layer: 2,
          severity: "info",
          field: "corroboratingEvidence",
          code: "corr_missing",
          message: "",
          overridable: true,
        },
      ])
    ).toBe(true);
  });

  it("allows submission when blockers are explicitly overridden", () => {
    expect(
      canProceed([
        {
          layer: 1,
          severity: "block",
          code: "value_missing",
          message: "",
          overridable: true,
          overridden: true,
        },
      ])
    ).toBe(true);
  });
});
