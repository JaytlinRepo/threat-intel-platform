import { describe, expect, it } from "vitest";
import {
  BULK_LOOKUP_MAX_SIZE,
  isEphemeralLookupSessionId,
} from "@/lib/ide/bulk-lookup";
import {
  assertBulkLookupUploadFile,
  parseBulkLookupUploadText,
} from "@/lib/ide/bulk-lookup-upload";

describe("bulk lookup upload parse", () => {
  it("extracts one indicator per line", () => {
    const parsed = parseBulkLookupUploadText("1.2.3.4\nevil.example\n");
    expect(parsed).toEqual({
      ok: true,
      values: expect.arrayContaining(["1.2.3.4", "evil.example"]),
    });
  });

  it("reads the first CSV column and skips a header", () => {
    const parsed = parseBulkLookupUploadText(
      "indicator,notes\n8.8.8.8,resolver\nmalicious.test,c2\n"
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.values).toEqual(expect.arrayContaining(["8.8.8.8", "malicious.test"]));
    }
  });

  it("refangs defanged tokens in an uploaded list", () => {
    const parsed = parseBulkLookupUploadText("hxxp://bad[.]example[.]com/path\n");
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.values.some((value) => value.includes("bad.example.com"))).toBe(true);
    }
  });

  it("rejects an empty file", () => {
    expect(parseBulkLookupUploadText("   \n")).toEqual({
      ok: false,
      message: "This file does not contain any indicators.",
    });
  });

  it("rejects lists over the 100-indicator cap", () => {
    const lines = Array.from(
      { length: BULK_LOOKUP_MAX_SIZE + 1 },
      (_, index) => `10.0.${Math.floor(index / 250)}.${index % 250}`
    ).join("\n");
    const parsed = parseBulkLookupUploadText(lines);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.message).toMatch(/Maximum is 100/);
    }
  });

  it("accepts a full 100-indicator list", () => {
    const lines = Array.from(
      { length: BULK_LOOKUP_MAX_SIZE },
      (_, index) => `10.1.${Math.floor(index / 250)}.${index % 250}`
    ).join("\n");
    const parsed = parseBulkLookupUploadText(lines);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.values).toHaveLength(BULK_LOOKUP_MAX_SIZE);
    }
  });
});

describe("bulk lookup upload file guard", () => {
  it("rejects an empty blob", () => {
    expect(assertBulkLookupUploadFile(new File([], "empty.txt"))).toMatch(/empty/i);
  });
});

describe("ephemeral lookup session ids", () => {
  it("recognizes bulk list session ids", () => {
    expect(isEphemeralLookupSessionId("ephemeral:abc")).toBe(true);
    expect(isEphemeralLookupSessionId("clxyz123")).toBe(false);
  });
});
