import { describe, expect, it } from "vitest";
import {
  callingCodeByIso,
  callingCodeOptionLabel,
  CALLING_CODES,
  DEFAULT_CALLING_ISO,
} from "@/lib/auth/calling-codes";
import {
  composeE164,
  maskPhoneNumber,
  nationalPhoneDigits,
  normalizePhoneNumber,
  usPhoneInputDigits,
} from "@/lib/auth/phone";

describe("normalizePhoneNumber", () => {
  it("adds +1 for a 10-digit number", () => {
    expect(normalizePhoneNumber("5551234567")).toBe("+15551234567");
  });

  it("accepts a pasted E.164 number", () => {
    expect(normalizePhoneNumber("+1 (555) 123-4567")).toBe("+15551234567");
  });

  it("rejects empty input", () => {
    expect(() => normalizePhoneNumber("   ")).toThrow(/required/i);
  });

  it("rejects numbers that are too short", () => {
    expect(() => normalizePhoneNumber("5551234")).toThrow(/valid phone number/i);
  });
});

describe("composeE164", () => {
  it("uses the selected country calling code", () => {
    expect(composeE164("US", "5551234567")).toBe("+15551234567");
    expect(composeE164("GB", "7911123456")).toBe("+447911123456");
  });

  it("strips a leading zero on international numbers", () => {
    expect(composeE164("GB", "07911123456")).toBe("+447911123456");
  });

  it("requires 10 digits for the United States", () => {
    expect(() => composeE164("US", "5551234")).toThrow(/valid phone number/i);
  });
});

describe("calling codes", () => {
  it("defaults to the United States and labels the country name with the code", () => {
    expect(DEFAULT_CALLING_ISO).toBe("US");
    expect(CALLING_CODES[0]?.iso).toBe("US");
    expect(callingCodeOptionLabel(callingCodeByIso("US"))).toBe("United States (+1)");
  });
});

describe("usPhoneInputDigits", () => {
  it("keeps only the first 10 digits", () => {
    expect(usPhoneInputDigits("(555) 123-4567 extra")).toBe("5551234567");
    expect(nationalPhoneDigits("07911 123456 extra", 10)).toBe("0791112345");
  });
});

describe("maskPhoneNumber", () => {
  it("masks the middle digits", () => {
    expect(maskPhoneNumber("+15551234567")).toContain("•••");
    expect(maskPhoneNumber("+15551234567")).toMatch(/67$/);
  });
});
