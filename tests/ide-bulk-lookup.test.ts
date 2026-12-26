import { describe, expect, it } from "vitest";
import {
  BULK_LOOKUP_MAX_SIZE,
  bulkCollectionDisplayTitle,
  defaultBulkCollectionTitle,
  filterBulkLookupRows,
  firstBulkLookupRowWithSession,
  mapWithConcurrency,
  maxBulkLookupLine,
  normalizeBulkCollectionTitle,
  partitionBulkAddSegments,
  remapBulkLookupLines,
  searchBulkLookupRows,
  sortBulkLookupRows,
  summarizeBulkLookupRows,
} from "@/lib/ide/bulk-lookup";
import type { IdeBulkLookupRow } from "@/lib/ide/bulk-lookup";

const rows: IdeBulkLookupRow[] = [
  {
    line: 1,
    value: "1.2.3.4",
    sessionId: "s1",
    indicatorType: "ip",
    normalizedValue: "1.2.3.4",
    verdictChip: {
      score: 420,
      uncertaintyLow: 380,
      uncertaintyHigh: 460,
      completeness: 0.7,
      confidence: 0.7,
      severity: "medium",
    },
    headline: "Medium-risk IP",
  },
  {
    line: 2,
    value: "bad-value",
    error: "Invalid indicator",
  },
  {
    line: 3,
    value: "evil.example",
    sessionId: "s3",
    indicatorType: "domain",
    normalizedValue: "evil.example",
    verdictChip: {
      score: 780,
      uncertaintyLow: 720,
      uncertaintyHigh: 820,
      completeness: 0.8,
      confidence: 0.8,
      severity: "high",
    },
    headline: "High-risk domain",
  },
];

describe("bulk lookup helpers", () => {
  it("summarizes success and failure counts", () => {
    expect(summarizeBulkLookupRows(rows)).toEqual({
      total: 3,
      succeeded: 2,
      failed: 1,
      pending: 0,
    });
  });

  it("tracks pending rows separately from failures", () => {
    expect(
      summarizeBulkLookupRows([
        { line: 1, value: "1.2.3.4", pending: true },
        { line: 2, value: "8.8.8.8", sessionId: "s2" },
      ])
    ).toEqual({
      total: 2,
      succeeded: 1,
      failed: 0,
      pending: 1,
    });
  });

  it("filters failed rows", () => {
    expect(filterBulkLookupRows(rows, "failed")).toHaveLength(1);
    expect(filterBulkLookupRows(rows, "failed")[0]?.value).toBe("bad-value");
  });

  it("sorts by score with failures last", () => {
    const sorted = sortBulkLookupRows(rows, "score");
    expect(sorted.map((row) => row.value)).toEqual([
      "evil.example",
      "1.2.3.4",
      "bad-value",
    ]);
  });

  it("finds the first row with an embedded session", () => {
    const withSession = firstBulkLookupRowWithSession([
      { line: 1, value: "bad", error: "nope" },
      { line: 2, value: "1.2.3.4", session: { id: "s1" } as never },
    ]);
    expect(withSession?.line).toBe(2);
  });

  it("filters rows by substring across value, type, and headline", () => {
    expect(searchBulkLookupRows(rows, "evil")).toHaveLength(1);
    expect(searchBulkLookupRows(rows, "evil")[0]?.value).toBe("evil.example");
    expect(searchBulkLookupRows(rows, "domain")).toHaveLength(1);
    expect(searchBulkLookupRows(rows, "medium-risk")).toHaveLength(1);
    expect(searchBulkLookupRows(rows, "")).toEqual(rows);
  });

  it("runs work with bounded concurrency", async () => {
    const startedAt: number[] = [];
    const results = await mapWithConcurrency([1, 2, 3, 4, 5], 2, async (value, index) => {
      startedAt.push(Date.now());
      await new Promise((resolve) => setTimeout(resolve, value === 2 ? 30 : 5));
      return index;
    });
    expect(results).toEqual([0, 1, 2, 3, 4]);
    expect(startedAt.length).toBe(5);
  });

  it("uses default bulk title when no custom name is set", () => {
    expect(defaultBulkCollectionTitle(3)).toBe("Bulk (3)");
    expect(bulkCollectionDisplayTitle(3)).toBe("Bulk (3)");
    expect(bulkCollectionDisplayTitle(3, "  ")).toBe("Bulk (3)");
  });

  it("prefers a trimmed custom collection title", () => {
    expect(bulkCollectionDisplayTitle(5, "  Phishing wave  ")).toBe("Phishing wave");
    expect(normalizeBulkCollectionTitle("  ")).toBeUndefined();
  });

  it("remaps appended row line numbers after an existing batch", () => {
    const existing = [{ line: 1, value: "1.2.3.4" }, { line: 2, value: "8.8.8.8" }];
    const appended = [{ line: 1, value: "evil.example" }];
    expect(maxBulkLookupLine(existing)).toBe(2);
    expect(remapBulkLookupLines(appended, 2)).toEqual([{ line: 3, value: "evil.example" }]);
  });

  it("rejects duplicate segments when adding to a collection", () => {
    const existing = [
      { line: 1, value: "1.2.3.4", normalizedValue: "1.2.3.4" },
      { line: 2, value: "evil.example", normalizedValue: "evil.example" },
    ];
    expect(
      partitionBulkAddSegments(["8.8.8.8", "1.2.3.4", "8.8.8.8"], existing)
    ).toEqual({
      accepted: ["8.8.8.8"],
      duplicates: ["1.2.3.4", "8.8.8.8"],
    });
  });

  it("caps a bulk list at 100 indicators", () => {
    expect(BULK_LOOKUP_MAX_SIZE).toBe(100);
  });
});
