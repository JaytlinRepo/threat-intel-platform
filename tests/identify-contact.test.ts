import { describe, expect, it } from "vitest";
import { parseContactInput } from "@/lib/auth/identify-contact";
import { confirmPasswordError, passwordStrengthError } from "@/lib/auth/password";

describe("parseContactInput", () => {
  it("parses email addresses", () => {
    expect(parseContactInput("User@Example.com")).toEqual({
      kind: "email",
      value: "user@example.com",
    });
  });

  it("parses E.164 phone numbers", () => {
    expect(parseContactInput("+1 (555) 123-4567")).toEqual({
      kind: "phone",
      value: "+15551234567",
    });
  });

  it("rejects invalid email", () => {
    expect(() => parseContactInput("not-an-email")).toThrow(/valid phone number/i);
  });
});

describe("password confirmation", () => {
  it("requires matching passwords", () => {
    expect(confirmPasswordError("password1234", "password1234")).toBeNull();
    expect(confirmPasswordError("password1234", "different1234")).toBe(
      "Passwords do not match."
    );
  });

  it("enforces strength before match", () => {
    expect(passwordStrengthError("short")).toMatch(/at least/i);
  });
});
