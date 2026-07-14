import { getDb } from "@/lib/db/transaction-context";
import { isDatabaseConfigured } from "@/lib/db/config";
import type { Prisma } from "@prisma/client";
import { isEmailDeliveryConfigured, isEmailDevLogMode } from "./config";
import { isNonDeliverableEmailAddress } from "./non-deliverable";
import type { SendEmailInput, SendEmailResult } from "./types";

function normalizeRecipients(to: string | string[]): string[] {
  const list = Array.isArray(to) ? to : [to];
  return [...new Set(list.map((e) => e.trim()).filter(Boolean))];
}

/**
 * Reject accidental JSON payloads used as the message body. Customer and ops
 * mail must be HTML (or plain text), never a dumped object.
 */
export function assertHumanReadableEmailBodies(input: {
  html: string;
  text?: string;
}): void {
  const html = input.html.trim();
  if (!html) {
    throw new Error("Email html body is required.");
  }
  if (!html.includes("<") && (html.startsWith("{") || html.startsWith("["))) {
    throw new Error("Email html body must be HTML, not JSON.");
  }
  const text = input.text?.trim();
  if (!text) return;
  if (!(text.startsWith("{") || text.startsWith("["))) return;
  try {
    JSON.parse(text);
  } catch {
    return;
  }
  throw new Error("Email text body must not be JSON.");
}

async function recordDelivery(input: SendEmailInput & SendEmailResult & { toAddress: string }) {
  if (!isDatabaseConfigured()) return;
  try {
    await getDb().emailDelivery.create({
      data: {
        tenantId: input.tenantId ?? null,
        userId: input.userId ?? null,
        purpose: input.purpose,
        eventType: input.eventType ?? null,
        fromAddress: input.from,
        toAddress: input.toAddress,
        subject: input.subject,
        status: input.status,
        providerId: input.providerId ?? null,
        error: input.error ?? null,
        metadata: (input.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
  } catch (err) {
    console.error("[email] failed to record delivery", err);
  }
}

async function sendViaResend(input: SendEmailInput, to: string): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY!.trim();
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: input.from,
      to: [to],
      subject: input.subject,
      html: input.html,
      ...(input.text?.trim() ? { text: input.text.trim() } : {}),
      reply_to: input.replyTo,
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    const result: SendEmailResult = { status: "failed", error: text };
    await recordDelivery({ ...input, ...result, toAddress: to });
    return result;
  }

  const payload = (await response.json()) as { id?: string };
  const result: SendEmailResult = { status: "sent", providerId: payload.id };
  await recordDelivery({ ...input, ...result, toAddress: to });
  return result;
}

/**
 * Send email via Resend when configured; otherwise log in dev mode.
 * Writes an EmailDelivery row when DATABASE_URL is set.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult[]> {
  assertHumanReadableEmailBodies({ html: input.html, text: input.text });

  const recipients = normalizeRecipients(input.to);
  if (recipients.length === 0) {
    return [{ status: "skipped", error: "No recipients" }];
  }

  const results: SendEmailResult[] = [];

  for (const to of recipients) {
    if (isNonDeliverableEmailAddress(to)) {
      console.info(
        `[email] skipped non-deliverable address ${to} (${input.purpose}${
          input.eventType ? `/${input.eventType}` : ""
        })`
      );
      const result: SendEmailResult = {
        status: "skipped",
        error: "Non-deliverable test/fixture address",
      };
      await recordDelivery({ ...input, ...result, toAddress: to });
      results.push(result);
      continue;
    }

    if (isEmailDeliveryConfigured()) {
      results.push(await sendViaResend(input, to));
      continue;
    }

    if (isEmailDevLogMode()) {
      console.info(
        `[email] ${input.purpose}${input.eventType ? `/${input.eventType}` : ""} → ${to}\n  subject: ${input.subject}\n  from: ${input.from}`
      );
      const result: SendEmailResult = { status: "dev_logged", devLogged: true };
      await recordDelivery({ ...input, ...result, toAddress: to });
      results.push(result);
      continue;
    }

    const result: SendEmailResult = {
      status: "failed",
      error: "Email delivery is not configured (set RESEND_API_KEY or EMAIL_DEV_LOG_MODE=1)",
    };
    await recordDelivery({ ...input, ...result, toAddress: to });
    results.push(result);
  }

  return results;
}
