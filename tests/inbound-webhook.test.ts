import { describe, expect, it } from "vitest";
import {
  normalizeInboundWebhookPayload,
  signInboundWebhookBody,
  verifyInboundWebhookSignature,
} from "@/lib/integrations/inbound-webhook";

describe("inbound webhook signature", () => {
  it("verifies sha256 HMAC signatures", () => {
    const secret = "test-webhook-secret";
    const body = JSON.stringify({ hello: "world" });
    process.env.INTEGRATION_INBOUND_WEBHOOK_SECRET = secret;
    const signature = `sha256=${signInboundWebhookBody(secret, body)}`;
    expect(verifyInboundWebhookSignature(body, signature)).toBe(true);
    expect(verifyInboundWebhookSignature(body, "sha256=deadbeef")).toBe(false);
    delete process.env.INTEGRATION_INBOUND_WEBHOOK_SECRET;
  });
});

describe("normalizeInboundWebhookPayload", () => {
  it("maps webhook rows to workspace observations", () => {
    const rows = normalizeInboundWebhookPayload(
      {
        integrationId: "int_splunk",
        workspaceId: "ws_partner_alpha",
        observations: [
          {
            indicatorValue: "198.51.100.44",
            encounterCount: 3,
            dispositionOutcome: "blocked",
            lastObservedAt: "2026-06-16T10:00:00.000Z",
          },
        ],
      },
      "splunk_es"
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      workspaceId: "ws_partner_alpha",
      indicatorType: "ip",
      indicatorValue: "198.51.100.44",
      encounterCount: 3,
      dispositionOutcome: "blocked",
    });
    expect(rows[0]!.externalId).toContain("webhook:splunk_es");
  });
});
