import { describe, expect, it } from "vitest";
import { maskPhoneNumber, normalizePhoneNumber } from "@/lib/auth/phone";

describe("normalizePhoneNumber", () => {
  it("normalizes US numbers with country code", () => {
    expect(normalizePhoneNumber("+1 (555) 123-4567")).toBe("+15551234567");
  });

  it("adds +1 for 10-digit US numbers", () => {
    expect(normalizePhoneNumber("5551234567")).toBe("+15551234567");
  });

  it("rejects empty input", () => {
    expect(() => normalizePhoneNumber("   ")).toThrow(/required/i);
  });

  it("rejects numbers that are too short", () => {
    expect(() => normalizePhoneNumber("+1234")).toThrow(/valid phone/i);
  });
});

describe("maskPhoneNumber", () => {
  it("masks the middle digits", () => {
    expect(maskPhoneNumber("+15551234567")).toContain("•••");
    expect(maskPhoneNumber("+15551234567")).toMatch(/67$/);
  });
});
