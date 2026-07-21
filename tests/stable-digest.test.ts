import { describe, expect, it } from "vitest";
import { stableHexDigest } from "@/lib/stable-digest";

describe("stableHexDigest", () => {
  it("is deterministic for the same input", () => {
    expect(stableHexDigest("ip:203.0.113.71", 24)).toBe(
      stableHexDigest("ip:203.0.113.71", 24)
    );
  });

  it("differs for distinct inputs", () => {
    expect(stableHexDigest("ip:203.0.113.71", 24)).not.toBe(
      stableHexDigest("ip:203.0.113.72", 24)
    );
  });

  it("respects hexLength", () => {
    expect(stableHexDigest("url:https://cdn.example/a", 24)).toHaveLength(24);
    expect(stableHexDigest("url:https://cdn.example/a", 12)).toHaveLength(12);
  });
});
