import { describe, expect, it } from "vitest";
import {
  formatLookupAuthorName,
  remarkBodiesMatch,
  validateLookupRemarkInput,
} from "@/lib/ide/community-remarks";

describe("lookup community remark validation", () => {
  it("requires minimum analytical context", () => {
    const result = validateLookupRemarkInput({
      remarkKind: "context",
      body: "too short",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("40");
    }
  });

  it("accepts a substantive remark with optional observed date", () => {
    const result = validateLookupRemarkInput({
      remarkKind: "malicious_activity",
      body: "SSH brute-force attempts against port 22 from this IP over three days in June 2026.",
      observedAt: "2026-06-01",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.remarkKind).toBe("malicious_activity");
      expect(result.observedAt).toBeInstanceOf(Date);
    }
  });

  it("rejects unknown remark categories", () => {
    const result = validateLookupRemarkInput({
      remarkKind: "phishing",
      body: "This IP hosted a credential phishing page targeting our finance team last week.",
    });
    expect(result.ok).toBe(false);
  });

  it("matches duplicate bodies case-insensitively", () => {
    expect(
      remarkBodiesMatch(
        "Scanner hitting port 443 daily.",
        "  scanner hitting port 443 daily.  "
      )
    ).toBe(true);
  });

  it("formats author display names for privacy", () => {
    expect(formatLookupAuthorName("Jane Analyst")).toBe("Jane A.");
    expect(formatLookupAuthorName("Madonna")).toBe("Madonna");
    expect(formatLookupAuthorName("")).toBe("Community member");
  });
});
