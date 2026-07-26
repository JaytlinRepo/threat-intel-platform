// Share-link core — token, expiry, TLP guard, and URL building for public
// read-only report permalinks.

import { describe, expect, it } from "vitest";
import {
  buildShareUrl,
  isShareExpired,
  isShareableTlp,
  shareExpiryFrom,
  SHARE_EXPIRY_DAYS,
} from "@/lib/ide/lookup-share";

describe("expiry", () => {
  it("treats null expiresAt as never expired (Lookup forever)", () => {
    expect(isShareExpired(null)).toBe(false);
    expect(isShareExpired(undefined)).toBe(false);
  });

  it("still supports dated expiry for enterprise report shares", () => {
    const now = new Date("2026-07-09T00:00:00Z");
    const expiresAt = shareExpiryFrom(now);
    const days = (expiresAt.getTime() - now.getTime()) / (24 * 60 * 60 * 1000);
    expect(days).toBe(SHARE_EXPIRY_DAYS);
    expect(isShareExpired(expiresAt, now)).toBe(false);
    expect(isShareExpired(expiresAt, new Date("2026-11-01T00:00:00Z"))).toBe(true);
  });
});

describe("TLP guard", () => {
  it("blocks TLP:RED from public sharing, allows the rest", () => {
    expect(isShareableTlp("TLP:RED")).toBe(false);
    expect(isShareableTlp("tlp:red")).toBe(false);
    expect(isShareableTlp("TLP:AMBER")).toBe(true);
    expect(isShareableTlp("TLP:GREEN")).toBe(true);
    expect(isShareableTlp("TLP:CLEAR")).toBe(true);
    expect(isShareableTlp(null)).toBe(true);
  });
});

describe("share URL", () => {
  it("builds a /lookup/shared/<token> URL without double slashes", () => {
    expect(buildShareUrl("https://intellescope.io/", "abc123")).toBe(
      "https://intellescope.io/lookup/shared/abc123"
    );
    expect(buildShareUrl("http://localhost:3001", "t")).toBe(
      "http://localhost:3001/lookup/shared/t"
    );
  });
});
