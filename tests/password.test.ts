import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword, passwordStrengthError } from "@/lib/auth/password";

describe("password hashing", () => {
  it("verifies a correct password against its hash", () => {
    const hash = hashPassword("correct horse battery");
    expect(verifyPassword("correct horse battery", hash)).toBe(true);
  });

  it("rejects an incorrect password", () => {
    const hash = hashPassword("correct horse battery");
    expect(verifyPassword("wrong password here", hash)).toBe(false);
  });

  it("produces a unique salt per hash", () => {
    const a = hashPassword("same password value");
    const b = hashPassword("same password value");
    expect(a).not.toEqual(b);
    expect(verifyPassword("same password value", a)).toBe(true);
    expect(verifyPassword("same password value", b)).toBe(true);
  });

  it("rejects malformed stored hashes", () => {
    expect(verifyPassword("anything", "not-a-valid-hash")).toBe(false);
    expect(verifyPassword("anything", "")).toBe(false);
  });
});

describe("password strength", () => {
  it("rejects short passwords", () => {
    expect(passwordStrengthError("short1")).toContain("at least");
  });

  it("requires a letter and a number", () => {
    expect(passwordStrengthError("alllettersonly")).toContain("letter and one number");
    expect(passwordStrengthError("123456789012")).toContain("letter and one number");
  });

  it("accepts a strong password", () => {
    expect(passwordStrengthError("Analyst2026Access")).toBeNull();
  });
});
