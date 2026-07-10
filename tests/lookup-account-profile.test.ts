import { describe, expect, it } from "vitest";
import { confirmPasswordError, passwordStrengthError } from "@/lib/auth/password";

describe("lookup account password change validation", () => {
  it("rejects weak new passwords", () => {
    expect(passwordStrengthError("short")).toMatch(/at least/i);
  });

  it("requires matching confirmation", () => {
    expect(confirmPasswordError("validpassword1", "validpassword2")).toBe(
      "Passwords do not match."
    );
  });
});
