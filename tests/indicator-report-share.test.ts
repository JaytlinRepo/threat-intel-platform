import { describe, expect, it } from "vitest";
import {
  buildIndicatorReportShareUrl,
  isShareableTlp,
} from "@/lib/indicator-report-share";

describe("indicator report share helpers", () => {
  it("blocks TLP:RED", () => {
    expect(isShareableTlp("TLP:RED")).toBe(false);
    expect(isShareableTlp("TLP:AMBER")).toBe(true);
  });

  it("builds the enterprise shared report path", () => {
    expect(buildIndicatorReportShareUrl("https://example.com", "tok_abc")).toBe(
      "https://example.com/shared/reports/tok_abc"
    );
  });
});
