import { describe, expect, it } from "vitest";
import {
  formatCompactIndicatorValue,
  indicatorValueNeedsCompactDisplay,
} from "@/lib/indicator-display";

describe("indicator display", () => {
  const hash =
    "8cbd471193356081e70ab3c4def567890abcdef1234567890abcdef1234567890";

  it("abbreviates long hashes for compact lists", () => {
    expect(formatCompactIndicatorValue("hash_sha256", hash)).toBe(
      "8cbd471193…1234567890"
    );
  });

  it("leaves short values unchanged", () => {
    expect(formatCompactIndicatorValue("ip", "61.110.31.24")).toBe("61.110.31.24");
  });

  it("flags hashes that need compact display", () => {
    expect(indicatorValueNeedsCompactDisplay("hash_sha256", hash)).toBe(true);
    expect(indicatorValueNeedsCompactDisplay("ip", "61.110.31.24")).toBe(false);
  });
});
