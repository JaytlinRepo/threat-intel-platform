import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  signResendWebhookForTest,
  verifyResendWebhook,
} from "@/lib/email/resend-webhook-verify";
import { handleResendWebhookEvent } from "@/lib/email/resend-webhook-handler";
import * as opsAlerts from "@/lib/email/ops-alerts";
import * as deliveryUpdate from "@/lib/email/update-delivery-from-webhook";

const TEST_SECRET = "whsec_" + Buffer.from("test-webhook-secret-key!!").toString("base64");

function makeSignedEvent(input: {
  type: string;
  data: Record<string, unknown>;
  timestamp?: string;
}) {
  const payload = JSON.stringify({
    type: input.type,
    created_at: "2026-07-09T21:00:00.000Z",
    data: input.data,
  });
  const timestamp = input.timestamp ?? String(Math.floor(Date.now() / 1000));
  const headers = signResendWebhookForTest({
    payload,
    secret: TEST_SECRET,
    msgId: "msg_test_123",
    timestamp,
  });
  return { payload, headers };
}

describe("verifyResendWebhook", () => {
  it("accepts a valid signed payload", () => {
    const { payload, headers } = makeSignedEvent({
      type: "email.bounced",
      data: { email_id: "abc", to: ["user@example.com"] },
    });

    const event = verifyResendWebhook({ payload, headers, secret: TEST_SECRET });
    expect(event.type).toBe("email.bounced");
    expect(event.data.email_id).toBe("abc");
  });

  it("rejects an invalid signature", () => {
    const { payload, headers } = makeSignedEvent({
      type: "email.failed",
      data: { email_id: "abc" },
    });
    headers["svix-signature"] = "v1,invalidsignaturevaluehere000000000000000000=";

    expect(() =>
      verifyResendWebhook({ payload, headers, secret: TEST_SECRET })
    ).toThrow("Invalid webhook signature");
  });

  it("rejects stale timestamps", () => {
    const stale = String(Math.floor(Date.now() / 1000) - 600);
    const { payload, headers } = makeSignedEvent({
      type: "email.failed",
      data: { email_id: "abc" },
      timestamp: stale,
    });

    expect(() =>
      verifyResendWebhook({ payload, headers, secret: TEST_SECRET })
    ).toThrow("outside tolerance window");
  });
});

describe("handleResendWebhookEvent", () => {
  beforeEach(() => {
    vi.spyOn(opsAlerts, "sendOpsAlert").mockResolvedValue([{ status: "sent" }]);
    vi.spyOn(deliveryUpdate, "updateEmailDeliveryFromWebhook").mockResolvedValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sends an ops alert on hard bounces", async () => {
    await handleResendWebhookEvent({
      type: "email.bounced",
      created_at: "2026-07-09T21:00:00.000Z",
      data: {
        email_id: "email_123",
        to: ["user@example.com"],
        from: "Intellescope <noreply@intellescope.io>",
        subject: "Verify your email",
        bounce: { type: "Permanent", subType: "Suppressed", message: "Suppressed by provider" },
      },
    });

    expect(deliveryUpdate.updateEmailDeliveryFromWebhook).toHaveBeenCalledWith(
      expect.objectContaining({ providerId: "email_123", status: "bounced" })
    );
    expect(opsAlerts.sendOpsAlert).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: "email_bounced",
        title: expect.stringContaining("user@example.com"),
      })
    );
  });

  it("updates delivery without ops alert on delivered", async () => {
    await handleResendWebhookEvent({
      type: "email.delivered",
      created_at: "2026-07-09T21:00:00.000Z",
      data: {
        email_id: "email_456",
        to: ["user@example.com"],
      },
    });

    expect(deliveryUpdate.updateEmailDeliveryFromWebhook).toHaveBeenCalledWith(
      expect.objectContaining({ status: "delivered" })
    );
    expect(opsAlerts.sendOpsAlert).not.toHaveBeenCalled();
  });

  it("does not ops-alert when an ops alert itself bounces", async () => {
    await handleResendWebhookEvent({
      type: "email.bounced",
      created_at: "2026-07-09T21:00:00.000Z",
      data: {
        email_id: "email_ops_bounce",
        to: ["jbaskew_icloud.com#EXT#@jbaskewicloud.onmicrosoft.com"],
        from: "Intellescope Ops <alerts@intellescope.io>",
        subject: "[Ops] Email bounced: platform.admin@threatgrid.app",
        bounce: { type: "Transient", subType: "General", message: "DNS lookup failed" },
      },
    });

    expect(deliveryUpdate.updateEmailDeliveryFromWebhook).toHaveBeenCalled();
    expect(opsAlerts.sendOpsAlert).not.toHaveBeenCalled();
  });

  it("ignores unhandled event types", async () => {
    await handleResendWebhookEvent({
      type: "email.opened",
      created_at: "2026-07-09T21:00:00.000Z",
      data: { email_id: "email_789" },
    });

    expect(deliveryUpdate.updateEmailDeliveryFromWebhook).not.toHaveBeenCalled();
    expect(opsAlerts.sendOpsAlert).not.toHaveBeenCalled();
  });
});
