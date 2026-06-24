import { describe, expect, it } from "vitest";
import { countryNameFromCode, formatCountryLabel } from "@/lib/country-codes";

describe("country codes", () => {
  it("resolves ISO alpha-2 to English name", () => {
    expect(countryNameFromCode("RU")).toBe("Russia");
    expect(countryNameFromCode("US")).toBe("United States");
    expect(countryNameFromCode("DE")).toBe("Germany");
  });

  it("formats name and abbreviation together", () => {
    expect(formatCountryLabel("RU")).toBe("Russia · RU");
    expect(formatCountryLabel("RU", "Russia")).toBe("Russia · RU");
    expect(formatCountryLabel(undefined, "Russia")).toBe("Russia");
  });
});
