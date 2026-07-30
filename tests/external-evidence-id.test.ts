import { describe, expect, it } from "vitest";
import { externalEvidenceId } from "@/lib/external-evidence-id";

describe("externalEvidenceId", () => {
  it("keeps the ev_ext_ prefix the persistence layer filters on", () => {
    expect(externalEvidenceId("rdap:foo.bar.com:registration")).toMatch(/^ev_ext_/);
  });

  it("is idempotent — the same externalId always maps to the same id", () => {
    const id = "otx:pulse:abc-123";
    expect(externalEvidenceId(id)).toBe(externalEvidenceId(id));
  });

  it("distinguishes externalIds that differ only in punctuation", () => {
    // Two genuinely different domains whose readable slug is identical
    // (`_foo_bar_com_`). Without the raw-value digest these collapse to the
    // same id and the second claim's evidence is silently dropped by dedup.
    const dotted = externalEvidenceId("rdap:foo.bar.com:registration");
    const hyphenated = externalEvidenceId("rdap:foo-bar.com:registration");
    expect(dotted).not.toBe(hyphenated);
  });
});
