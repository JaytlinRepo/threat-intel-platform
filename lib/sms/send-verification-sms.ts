import { maskPhoneNumber } from "@/lib/auth/phone";

export interface SendVerificationSmsResult {
  delivered: boolean;
  devCode?: string;
}

function phoneVerificationDevMode(): boolean {
  return process.env.PHONE_VERIFICATION_DEV_MODE === "1";
}

function twilioConfigured(): boolean {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID?.trim() &&
      process.env.TWILIO_AUTH_TOKEN?.trim() &&
      process.env.TWILIO_PHONE_NUMBER?.trim()
  );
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

async function deliverSms(phone: string, body: string): Promise<SendVerificationSmsResult> {
  if (twilioConfigured()) {
    const accountSid = process.env.TWILIO_ACCOUNT_SID!.trim();
    const authToken = process.env.TWILIO_AUTH_TOKEN!.trim();
    const from = process.env.TWILIO_PHONE_NUMBER!.trim();
    const credentials = Buffer.from(`${accountSid}:${authToken}`).toString("base64");

    const response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${credentials}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          To: phone,
          From: from,
          Body: body,
        }),
      }
    );

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(`SMS delivery failed (${response.status})${detail ? `: ${detail}` : ""}`);
    }

    return { delivered: true };
  }

  if (phoneVerificationDevMode()) {
    const codeMatch = body.match(/\b(\d{6})\b/);
    const code = codeMatch?.[1] ?? body;
    console.info(`[Lookup] SMS to ${maskPhoneNumber(phone)}: ${body}`);
    return { delivered: false, devCode: codeMatch ? code : undefined };
  }

  throw new Error(
    "SMS verification is not configured. Set TWILIO_* credentials or PHONE_VERIFICATION_DEV_MODE=1 for local testing."
  );
}
