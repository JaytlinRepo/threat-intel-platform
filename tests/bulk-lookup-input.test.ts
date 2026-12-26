import { describe, expect, it } from "vitest";
import { resolveBulkLookupValues } from "@/lib/ide/bulk-lookup-input";
import { BULK_LOOKUP_MAX_SIZE } from "@/lib/ide/bulk-lookup";

describe("resolveBulkLookupValues", () => {
  it("prefers an explicit values array", () => {
    const result = resolveBulkLookupValues({
      values: [" 203.0.113.45 ", "evil.example"],
      text: "ignored.example",
    });
    expect(result).toEqual({
      ok: true,
      values: ["203.0.113.45", "evil.example"],
    });
  });

  it("extracts a CSV/list from text when values is omitted", () => {
    const result = resolveBulkLookupValues({
      text: "indicator\n203.0.113.45\nevil.example\n",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.values).toContain("203.0.113.45");
    expect(result.values).toContain("evil.example");
  });

  it("rejects an empty payload", () => {
    const result = resolveBulkLookupValues({});
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain("values[] or text");
  });

  it("rejects more than the bulk cap", () => {
    const values = Array.from({ length: BULK_LOOKUP_MAX_SIZE + 1 }, (_, i) => `203.0.113.${i}`);
    const result = resolveBulkLookupValues({ values });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain(String(BULK_LOOKUP_MAX_SIZE));
  });
});
