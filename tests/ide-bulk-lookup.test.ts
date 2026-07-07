import { describe, expect, it } from "vitest";
import {
  filterBulkLookupRows,
  firstBulkLookupRowWithSession,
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
});
