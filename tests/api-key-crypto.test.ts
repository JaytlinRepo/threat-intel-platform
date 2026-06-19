import { describe, expect, it } from "vitest";
import {
  generatePersonalApiKeyMaterial,
  hashApiKeySecret,
  isPersonalApiKeySecret,
} from "@/lib/api/api-key-crypto";

describe("api-key-crypto", () => {
  it("generates pk_live secrets and stable hashes", () => {
    const material = generatePersonalApiKeyMaterial();
    expect(isPersonalApiKeySecret(material.secret)).toBe(true);
    expect(material.prefix).toContain("pk_live_");
    expect(hashApiKeySecret(material.secret)).toBe(material.secretHash);
  });

  it("rejects invalid bearer token shapes", () => {
    expect(isPersonalApiKeySecret("pk_test_short")).toBe(false);
    expect(isPersonalApiKeySecret("not_a_key")).toBe(false);
  });
});
