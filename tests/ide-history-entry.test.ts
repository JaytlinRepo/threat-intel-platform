import { describe, expect, it } from "vitest";
import { mergeIdeHistory } from "@/lib/ide/history-entry";

describe("mergeIdeHistory", () => {
  it("interleaves indicator and CVE rows by lastViewedAt", () => {
    const merged = mergeIdeHistory(
      [
        {
          id: "i1",
          indicatorType: "ip",
          value: "1.2.3.4",
          normalizedValue: "1.2.3.4",
          createdAt: "2026-07-17T10:00:00.000Z",
          lastViewedAt: "2026-07-17T12:00:00.000Z",
          verdictChip: null,
        },
      ],
      [
        {
          id: "c1",
          cveId: "CVE-2023-23397",
          createdAt: "2026-07-17T11:00:00.000Z",
          lastViewedAt: "2026-07-17T13:00:00.000Z",
        },
      ]
    );

    expect(merged).toHaveLength(2);
    expect(merged[0]).toMatchObject({ kind: "cve", cveId: "CVE-2023-23397" });
    expect(merged[1]).toMatchObject({ kind: "indicator", normalizedValue: "1.2.3.4" });
  });
});
