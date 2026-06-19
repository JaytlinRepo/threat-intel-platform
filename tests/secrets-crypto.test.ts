import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { decryptSecret, encryptSecret } from "@/lib/secrets/crypto";

describe("secrets crypto", () => {
  const prev = process.env.SECRETS_ENCRYPTION_KEY;

  beforeEach(() => {
    process.env.SECRETS_ENCRYPTION_KEY =
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
  });

  afterEach(() => {
    if (prev === undefined) delete process.env.SECRETS_ENCRYPTION_KEY;
    else process.env.SECRETS_ENCRYPTION_KEY = prev;
  });

  it("round-trips plaintext", () => {
    const cipher = encryptSecret("splunk-hec-token-value");
    expect(cipher.startsWith("v1:")).toBe(true);
    expect(decryptSecret(cipher)).toBe("splunk-hec-token-value");
  });
});
