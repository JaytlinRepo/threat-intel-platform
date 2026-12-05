import { maskPhoneNumber } from "@/lib/auth/phone";

export interface SendVerificationSmsResult {
  delivered: boolean;
  devCode?: string;
  /** Present when Twilio accepted the create call but delivery failed (e.g. A2P 30034). */
  error?: string;
  providerSid?: string;
}

function phoneVerificationDevMode(): boolean {
  return process.env.PHONE_VERIFICATION_DEV_MODE === "1";
}

function twilioConfigured(): boolean {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID?.trim() &&
      process.env.TWILIO_AUTH_TOKEN?.trim() &&
      (process.env.TWILIO_MESSAGING_SERVICE_SID?.trim() ||
        process.env.TWILIO_PHONE_NUMBER?.trim())
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function sendVerificationSms(input: {
  phone: string;
  code: string;
}): Promise<SendVerificationSmsResult> {
  const brand = process.env.NEXT_PUBLIC_BRAND_NAME ?? "Intellescope";
  const body = `Your ${brand} Lookup verification code is ${input.code}. It expires in 10 minutes.`;
  return deliverSms(input.phone, body);
}

export async function sendPasswordResetSms(input: {
  phone: string;
  code: string;
}): Promise<SendVerificationSmsResult> {
  const brand = process.env.NEXT_PUBLIC_BRAND_NAME ?? "Intellescope";
  const body = `Your ${brand} password reset code is ${input.code}. It expires in 10 minutes. Open the app to set a new password.`;
  return deliverSms(input.phone, body);
}

export async function sendMfaSms(input: {
  phone: string;
  code: string;
}): Promise<SendVerificationSmsResult> {
  const brand = process.env.NEXT_PUBLIC_BRAND_NAME ?? "Intellescope";
  const body = `Your ${brand} sign-in code is ${input.code}. It expires in 10 minutes.`;
  return deliverSms(input.phone, body);
}

async function deliverSms(phone: string, body: string): Promise<SendVerificationSmsResult> {
  if (twilioConfigured()) {
    const accountSid = process.env.TWILIO_ACCOUNT_SID!.trim();
    const authToken = process.env.TWILIO_AUTH_TOKEN!.trim();
    const messagingServiceSid = process.env.TWILIO_MESSAGING_SERVICE_SID?.trim();
    const from = process.env.TWILIO_PHONE_NUMBER?.trim();
    const credentials = Buffer.from(`${accountSid}:${authToken}`).toString("base64");

    const params = new URLSearchParams({ To: phone, Body: body });
    if (messagingServiceSid) {
      params.set("MessagingServiceSid", messagingServiceSid);
    } else if (from) {
      params.set("From", from);
    }

    const response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${credentials}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params,
      }
    );

    const detail = await response.text().catch(() => "");
    if (!response.ok) {
      return {
        delivered: false,
        error: `SMS delivery failed (${response.status})${detail ? `: ${detail}` : ""}`,
      };
    }

    let providerSid: string | undefined;
    let initialStatus: string | undefined;
    try {
      const created = JSON.parse(detail) as { sid?: string; status?: string; error_code?: number };
      providerSid = created.sid;
      initialStatus = created.status;
      if (created.error_code) {
        return {
          delivered: false,
          providerSid,
          error: `Twilio error ${created.error_code}`,
        };
      }
      if (initialStatus === "failed" || initialStatus === "undelivered") {
        return {
          delivered: false,
          providerSid,
          error: `Twilio status ${initialStatus}`,
        };
      }
    } catch {
      // Twilio returned non-JSON success — treat as accepted.
    }

    if (providerSid) {
      const confirmation = await confirmTwilioDelivery({
        accountSid,
        authToken,
        messageSid: providerSid,
      });
      if (!confirmation.delivered) {
        return {
          delivered: false,
          providerSid,
          error: confirmation.error,
        };
      }
    }

    return { delivered: true, providerSid };
  }

  if (phoneVerificationDevMode()) {
    const codeMatch = body.match(/\b(\d{6})\b/);
    const code = codeMatch?.[1] ?? body;
    console.info(`[Lookup] SMS to ${maskPhoneNumber(phone)}: ${body}`);
    return { delivered: false, devCode: codeMatch ? code : undefined };
  }

  return {
    delivered: false,
    error:
      "SMS verification is not configured. Set TWILIO_* credentials or PHONE_VERIFICATION_DEV_MODE=1 for local testing.",
  };
}

/**
 * US A2P failures (e.g. 30034) often accept the create call then flip to
 * undelivered within a couple seconds — poll briefly before claiming success.
 */
async function confirmTwilioDelivery(input: {
  accountSid: string;
  authToken: string;
  messageSid: string;
}): Promise<{ delivered: boolean; error?: string }> {
  const credentials = Buffer.from(`${input.accountSid}:${input.authToken}`).toString("base64");
  const url = `https://api.twilio.com/2010-04-01/Accounts/${input.accountSid}/Messages/${input.messageSid}.json`;
  const waitMs = [1200, 2000];

  for (const delay of waitMs) {
    await sleep(delay);
    const response = await fetch(url, {
      headers: { Authorization: `Basic ${credentials}` },
    });
    if (!response.ok) continue;
    const message = (await response.json()) as {
      status?: string;
      error_code?: number | null;
    };
    const status = message.status ?? "";
    if (status === "delivered" || status === "sent" || status === "receiving") {
      return { delivered: true };
    }
    if (status === "undelivered" || status === "failed") {
      return {
        delivered: false,
        error: message.error_code
          ? `Twilio ${message.error_code} (${status})`
          : `Twilio status ${status}`,
      };
    }
  }

  // Still queued/sending after polls — Twilio accepted it; treat as delivered.
  return { delivered: true };
}
