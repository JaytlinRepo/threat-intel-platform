import { describe, expect, it } from "vitest";
import { webhookEventTypeForPlatformEvent } from "@/lib/webhooks/event-map";

describe("webhookEventTypeForPlatformEvent", () => {
  it("maps indicator.submitted to indicator.created", () => {
    expect(webhookEventTypeForPlatformEvent("indicator.submitted")).toBe(
      "indicator.created"
    );
  });

  it("returns null for unmapped kinds", () => {
    expect(webhookEventTypeForPlatformEvent("integration.paused")).toBeNull();
  });
});
