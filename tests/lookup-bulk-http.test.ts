import { describe, expect, it } from "vitest";
import { parseLookupBulkHttpRequest } from "@/lib/lookup/http/bulk-request";
import { lookupBulkHttpError } from "@/lib/lookup/http/bulk-error";
import { compactBulkLookupRows } from "@/lib/lookup/bulk-remote";
import { UsageLimitError } from "@/lib/ide/usage";
import type { IdeBulkLookupRow } from "@/lib/ide/bulk-lookup";

describe("POST /api/lookup/bulk request parse", () => {
  it("reads JSON values and exportFormat", async () => {
    const request = new Request("http://localhost/api/lookup/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        values: ["203.0.113.45"],
        exportFormat: "csv",
      }),
    });
    const parsed = await parseLookupBulkHttpRequest(request);
    expect(parsed).toEqual({
      ok: true,
      values: ["203.0.113.45"],
      exportFormat: "csv",
    });
  });

  it("reads a CSV body as text/plain", async () => {
    const request = new Request("http://localhost/api/lookup/bulk?exportFormat=markdown", {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: "indicator\n203.0.113.45\nevil.example\n",
    });
    const parsed = await parseLookupBulkHttpRequest(request);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.exportFormat).toBe("markdown");
    expect(parsed.values).toContain("203.0.113.45");
    expect(parsed.values).toContain("evil.example");
  });

  it("reads a multipart list file", async () => {
    const form = new FormData();
    form.set(
      "file",
      new File(["203.0.113.45\nevil.example\n"], "list.csv", { type: "text/csv" })
    );
    form.set("exportFormat", "stix");
    const request = new Request("http://localhost/api/lookup/bulk", {
      method: "POST",
      body: form,
    });
    const parsed = await parseLookupBulkHttpRequest(request);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.exportFormat).toBe("stix");
    expect(parsed.values).toContain("203.0.113.45");
  });
});

describe("lookup bulk HTTP errors", () => {
  it("maps usage limits to 429", async () => {
    const response = lookupBulkHttpError(
      new UsageLimitError("Daily usage limit reached on the pro plan", "lookup")
    );
    expect(response.status).toBe(429);
  });

  it("maps plan gates to 403", async () => {
    const response = lookupBulkHttpError(new Error("Bulk lookup requires Pro or Max plan"));
    expect(response.status).toBe(403);
  });

  it("maps size errors to 400", async () => {
    const response = lookupBulkHttpError(new Error("Maximum 100 indicators per bulk run"));
    expect(response.status).toBe(400);
  });
});

describe("remote bulk payload", () => {
  it("ranks compact rows without storing extra session fields", () => {
    const rows: IdeBulkLookupRow[] = [
      {
        line: 1,
        value: "1.2.3.4",
        sessionId: "ephemeral:1",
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
      },
    ];
    expect(compactBulkLookupRows(rows)).toEqual([
      {
        rank: 1,
        line: 1,
        value: "1.2.3.4",
        type: "ip",
        sessionId: "ephemeral:1",
        score: 420,
        severity: "medium",
        activityClass: null,
        headline: null,
        error: null,
      },
    ]);
  });
});
