import { describe, expect, it } from "vitest";
import { describeInvalidIndicatorAttempt } from "@/lib/agent/invalid-indicator";

describe("describeInvalidIndicatorAttempt", () => {
  it("bails on a bare out-of-range IPv4 attempt", () => {
    expect(describeInvalidIndicatorAttempt("999.999.999.999")).toMatch(/isn't a valid IPv4/);
    expect(describeInvalidIndicatorAttempt("look up 999.999.999.999")).toMatch(/0 and 255/);
    expect(describeInvalidIndicatorAttempt("can you check this ip 256.1.1.1?")).toMatch(
      /256\.1\.1\.1/
    );
  });

  it("does not bail on a valid IPv4 — that should proceed to a real lookup", () => {
    expect(describeInvalidIndicatorAttempt("look up 8.8.8.8")).toBeNull();
    expect(describeInvalidIndicatorAttempt("203.0.113.50")).toBeNull();
  });

  it("does not hijack a research question that merely mentions a bad value", () => {
    // Association / research questions keep meaningful words after stripping.
    expect(
      describeInvalidIndicatorAttempt("is 999.999.999.999 related to this indicator?")
    ).toBeNull();
    expect(
      describeInvalidIndicatorAttempt("why would someone spoof 999.999.999.999 in logs?")
    ).toBeNull();
  });

  it("returns null when there is no IPv4-shaped token at all", () => {
    expect(describeInvalidIndicatorAttempt("what is Cobalt Strike?")).toBeNull();
    expect(describeInvalidIndicatorAttempt("look up evil.example.com")).toBeNull();
  });
});
