import { NextResponse } from "next/server";
import { handleResendWebhookEvent } from "@/lib/email/resend-webhook-handler";
import { verifyResendWebhook } from "@/lib/email/resend-webhook-verify";
import type { ResendWebhookHeaders } from "@/lib/email/resend-webhook-types";

export async function POST(request: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return NextResponse.json({ error: "Webhook not configured" }, { status: 503 });
  }

  const payload = await request.text();
  const headers: ResendWebhookHeaders = {
    "svix-id": request.headers.get("svix-id") ?? "",
    "svix-timestamp": request.headers.get("svix-timestamp") ?? "",
    "svix-signature": request.headers.get("svix-signature") ?? "",
  };

  let event;
  try {
    event = verifyResendWebhook({ payload, headers, secret });
  } catch {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 400 });
  }

  try {
    await handleResendWebhookEvent(event);
  } catch (err) {
    console.error("[resend-webhook] handler error", err);
    return NextResponse.json({ error: "Webhook handler failed" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
