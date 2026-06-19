import { describe, expect, it } from "vitest";
import { buildIndicatorSubmission } from "@/lib/api/submit-indicator-from-body";

describe("buildIndicatorSubmission", () => {
  const actor = { id: "u_test", qualityScore: 0.8 };

  it("builds a provisional indicator with analyst evidence", () => {
    const result = buildIndicatorSubmission({
      actor,
      body: {
        type: "ip",
        value: "203.0.113.50",
        activityClass: "c2",
        sensitivity: "TLP:AMBER",
        context: "Observed beaconing from finance subnet during IR-4412.",
      },
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.indicator.state).toBe("provisional");
    expect(result.indicator.value).toBe("203.0.113.50");
    expect(result.evidence).toHaveLength(1);
    expect(result.evidence[0]?.claimType).toBe("human_analyst_assertion");
    expect(result.platformEvent.kind).toBe("indicator.submitted");
  });

  it("rejects invalid indicator types", () => {
    const result = buildIndicatorSubmission({
      actor,
      body: {
        type: "not_a_type",
        value: "203.0.113.50",
        activityClass: "c2",
        sensitivity: "TLP:AMBER",
        context: "test",
      },
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => "code" in e && e.code === "invalid_type")).toBe(true);
  });

  it("rejects schema validation failures", () => {
    const result = buildIndicatorSubmission({
      actor,
      body: {
        type: "ip",
        value: "",
        activityClass: "c2",
        sensitivity: "TLP:AMBER",
        context: "test",
      },
    });

    expect(result.ok).toBe(false);
  });
});
