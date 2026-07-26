import { describe, expect, it } from "vitest";
import {
  formatBulkLookupCsv,
  formatBulkLookupMarkdown,
  formatBulkLookupStix,
} from "@/lib/ide/bulk-lookup-export";
import type { IdeBulkLookupRow } from "@/lib/ide/bulk-lookup";

const rows: IdeBulkLookupRow[] = [
  {
    line: 2,
    value: "evil.example",
    sessionId: "s2",
    indicatorType: "domain",
    normalizedValue: "evil.example",
    verdictChip: {
      score: 820,
      uncertaintyLow: 700,
      uncertaintyHigh: 900,
      completeness: 0.8,
      confidence: 0.85,
      severity: "critical",
    },
    headline: "Likely C2 domain",
    session: {
      id: "s2",
      indicatorType: "domain",
      value: "evil.example",
      normalizedValue: "evil.example",
      enrichment: null,
      brief: null,
      mitreTechniqueIds: [],
      inferredActivityClass: "c2",
      notes: null,
      analystOutcome: null,
      lastManualEnrichmentAt: null,
      createdAt: "2026-07-22T00:00:00.000Z",
      lastViewedAt: "2026-07-22T00:00:00.000Z",
      verdict: null,
      verdictEvidence: [],
      verdictSources: [],
      verdictChip: {
        score: 820,
        uncertaintyLow: 700,
        uncertaintyHigh: 900,
        completeness: 0.8,
        confidence: 0.85,
        severity: "critical",
      },
      intelProfile: null,
      traits: [],
      tags: [],
      glanceWhy: null,
    },
  },
  {
    line: 1,
    value: "1.2.3.4",
    sessionId: "s1",
    indicatorType: "ip",
    normalizedValue: "1.2.3.4",
    verdictChip: {
      score: 120,
      uncertaintyLow: 80,
      uncertaintyHigh: 200,
      completeness: 0.5,
      confidence: 0.4,
      severity: "low",
    },
    headline: "Low concern",
  },
];

describe("formatBulkLookupExport", () => {
  it("renders CSV with ranked rows", () => {
    const csv = formatBulkLookupCsv(rows);
    expect(csv).toContain("Rank");
    expect(csv).toContain("evil.example");
    expect(csv).toContain("820");
  });

  it("renders markdown triage table", () => {
    const md = formatBulkLookupMarkdown(rows);
    expect(md).toContain("## Bulk Lookup triage");
    expect(md).toContain("evil.example");
    expect(md).toContain("Likely C2 domain");
  });

  it("builds a STIX bundle of indicator objects", () => {
    let n = 0;
    const stix = formatBulkLookupStix(rows, () => `id-${++n}`);
    const bundle = JSON.parse(stix) as { type: string; objects: { type: string }[] };
    expect(bundle.type).toBe("bundle");
    expect(bundle.objects.some((o) => o.type === "indicator")).toBe(true);
  });
});
