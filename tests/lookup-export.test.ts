import { describe, expect, it } from "vitest";
import {
  buildLookupExport,
  formatLookupExport,
  lookupExportToCsv,
  lookupExportToMarkdown,
  lookupExportToStix,
  orderExportClaims,
  type LookupExport,
} from "@/lib/ide/lookup-export";
import type { Evidence, Source } from "@/lib/types";

const SAMPLE: LookupExport = {
  value: "203.91.75.89",
  indicatorType: "ip",
  score: 219,
  severity: "medium",
  confidence: 0.62,
  notes: null,
  generatedAt: "2026-07-17T00:00:00.000Z",
  sources: ["ThreatFox", "AbuseIPDB"],
  claims: [
    {
      source: "ThreatFox",
      claimType: "malware_association",
      summary: "ThreatFox: botnet_cc · Cobalt Strike (confidence 75%)",
      signal: "supporting",
      assertedAt: "2026-07-16T00:00:00.000Z",
    },
    {
      source: "AbuseIPDB",
      claimType: "reputation",
      summary: "No abuse reports on file",
      signal: "contradicting",
      assertedAt: "2026-07-15T00:00:00.000Z",
    },
  ],
};

describe("orderExportClaims", () => {
  it("puts contradicting claims before supporting", () => {
    const ordered = orderExportClaims(SAMPLE.claims);
    expect(ordered[0].signal).toBe("contradicting");
    expect(ordered[1].signal).toBe("supporting");
  });
});

describe("lookupExportToMarkdown", () => {
  it("renders header facts and an evidence table", () => {
    const md = lookupExportToMarkdown(SAMPLE);
    expect(md).toContain("## 203.91.75.89");
    expect(md).toContain("**Score:** 219 / 1000");
    expect(md).toContain("**Severity:** Medium");
    expect(md).toContain("**Confidence:** 62%");
    expect(md).toContain("| Signal | Source | Claim |");
    expect(md).toContain("Cobalt Strike");
  });

  it("escapes pipe characters in claim text", () => {
    const md = lookupExportToMarkdown({
      ...SAMPLE,
      claims: [
        { source: "S", claimType: "x", summary: "a | b", signal: "neutral", assertedAt: "t" },
      ],
    });
    expect(md).toContain("a \\| b");
  });
});

describe("lookupExportToCsv", () => {
  // toCSV prepends a UTF-8 BOM and joins with CRLF (Excel compatibility).
  const rowsOf = (csv: string) => csv.replace(/^﻿/, "").split("\r\n");

  it("emits a header and one row per claim, quoting commas", () => {
    const lines = rowsOf(lookupExportToCsv(SAMPLE));
    expect(lines[0]).toBe(
      "indicator,type,score,severity,confidence,notes,signal,source,claim_type,claim,asserted_at"
    );
    expect(lines).toHaveLength(3); // header + 2 claims
    const csv2 = lookupExportToCsv({
      ...SAMPLE,
      claims: [
        { source: "S", claimType: "x", summary: "a, b, c", signal: "neutral", assertedAt: "t" },
      ],
    });
    expect(csv2).toContain('"a, b, c"'); // comma-bearing field quoted
  });

  it("still emits a data row when there are no claims", () => {
    expect(rowsOf(lookupExportToCsv({ ...SAMPLE, claims: [] }))).toHaveLength(2);
  });
});

describe("lookupExportToStix", () => {
  it("produces a valid STIX 2.1 bundle with an indicator SDO", () => {
    const json = lookupExportToStix(SAMPLE, () => "00000000-0000-0000-0000-000000000000");
    const bundle = JSON.parse(json);
    expect(bundle.type).toBe("bundle");
    const indicator = bundle.objects[0];
    expect(indicator.type).toBe("indicator");
    expect(indicator.spec_version).toBe("2.1");
    expect(indicator.pattern).toBe("[ipv4-addr:value = '203.91.75.89']");
    expect(indicator.pattern_type).toBe("stix");
    expect(indicator.indicator_types).toEqual(["malicious-activity"]);
    expect(indicator.confidence).toBe(62);
  });

  it("marks benign indicators and omits an unknown pattern", () => {
    const json = lookupExportToStix(
      { ...SAMPLE, indicatorType: "asn" as LookupExport["indicatorType"], severity: "benign" },
      () => "id"
    );
    const indicator = JSON.parse(json).objects[0];
    expect(indicator.indicator_types).toEqual(["benign"]);
    expect(indicator.pattern).toBeUndefined();
  });
});

describe("buildLookupExport", () => {
  it("maps verdict + evidence, resolving source names and dropping retracted claims", () => {
    const sources: Source[] = [
      {
        id: "src-tf",
        name: "ThreatFox",
        category: "feed",
        reliability: 0.7,
        agreementWith: {},
        independentDimension: "commercial-feeds",
        description: "",
      },
    ];
    const evidence: Evidence[] = [
      {
        id: "e1",
        subjectId: "i1",
        subjectKind: "indicator",
        claimType: "malware_association",
        claimValue: "  ThreatFox: Cobalt Strike  ",
        sourceId: "src-tf",
        sourceConfidence: 0.75,
        observedAt: "t",
        assertedAt: "2026-07-16T00:00:00.000Z",
        isTransitive: false,
        chainOfCustody: [],
        signal: "supporting",
      },
      {
        id: "e2",
        subjectId: "i1",
        subjectKind: "indicator",
        claimType: "reputation_assertion",
        claimValue: "retracted claim",
        sourceId: "src-unknown",
        sourceConfidence: 0.1,
        observedAt: "t",
        assertedAt: "t",
        isTransitive: false,
        chainOfCustody: [],
        signal: "contradicting",
        retractedAt: "2026-07-17T00:00:00.000Z",
      },
    ];
    const data = buildLookupExport({
      value: "203.91.75.89",
      indicatorType: "ip",
      verdictChip: { score: 219, confidence: 0.62, severity: "medium" },
      evidence,
      sources,
    });
    expect(data.claims).toHaveLength(1); // retracted dropped
    expect(data.claims[0].source).toBe("ThreatFox"); // id resolved to name
    expect(data.claims[0].summary).toBe("ThreatFox: Cobalt Strike"); // trimmed
    expect(data.sources).toEqual(["ThreatFox"]);
    expect(data.score).toBe(219);
  });
});

describe("formatLookupExport", () => {
  it("dispatches on format", () => {
    expect(formatLookupExport(SAMPLE, "markdown")).toContain("## 203.91.75.89");
    expect(formatLookupExport(SAMPLE, "csv")).toContain("indicator,type,score");
    expect(JSON.parse(formatLookupExport(SAMPLE, "stix")).type).toBe("bundle");
  });
});

describe("analyst notes travel with the artifact", () => {
  const WITH_NOTES: LookupExport = {
    ...SAMPLE,
    notes: "Escalated to tier-2. Owning team notified.",
  };

  it("carries the notes into Markdown", () => {
    const md = lookupExportToMarkdown(WITH_NOTES);
    expect(md).toContain("### Analyst notes");
    expect(md).toContain("Escalated to tier-2.");
  });

  it("omits the notes block when absent", () => {
    const md = lookupExportToMarkdown(SAMPLE);
    expect(md).not.toContain("Analyst notes");
  });

  it("carries the notes into a CSV column", () => {
    const csv = lookupExportToCsv(WITH_NOTES);
    expect(csv).toContain("Escalated to tier-2. Owning team notified.");
  });

  it("appends the notes to the STIX description", () => {
    const indicator = JSON.parse(
      lookupExportToStix(WITH_NOTES, () => "id")
    ).objects[0];
    expect(indicator.description).toContain("Analyst notes: Escalated to tier-2.");
  });

  it("buildLookupExport trims/normalizes whitespace-only notes to null", () => {
    const data = buildLookupExport({
      value: "203.91.75.89",
      indicatorType: "ip",
      verdictChip: { score: 219, confidence: 0.62, severity: "medium" },
      evidence: [],
      sources: [],
      notes: "   ",
    });
    expect(data.notes).toBeNull(); // whitespace-only notes normalize to null
  });
});
