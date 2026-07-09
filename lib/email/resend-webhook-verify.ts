import { createHmac, timingSafeEqual } from "node:crypto";
import type { ResendWebhookEvent, ResendWebhookHeaders } from "./resend-webhook-types";

const WEBHOOK_TOLERANCE_SECONDS = 300;

function decodeWebhookSecret(secret: string): Buffer {
  const trimmed = secret.trim();
  const encoded = trimmed.startsWith("whsec_") ? trimmed.slice("whsec_".length) : trimmed;
  return Buffer.from(encoded, "base64");
}

function parseSignatures(header: string): string[] {
  return header
    .split(" ")
    .map((part) => part.trim())
    .filter((part) => part.startsWith("v1,"))
    .map((part) => part.slice(3));
}

function signaturesMatch(expected: string, signatures: string[]): boolean {
  const expectedBuffer = Buffer.from(expected, "utf8");
  for (const signature of signatures) {
    const receivedBuffer = Buffer.from(signature, "utf8");
    if (expectedBuffer.length !== receivedBuffer.length) continue;
    if (timingSafeEqual(expectedBuffer, receivedBuffer)) return true;
  }
  return false;
}

export function verifyResendWebhook(input: {
  payload: string;
  headers: ResendWebhookHeaders;
  secret: string;
}): ResendWebhookEvent {
  const { payload, headers, secret } = input;
  const msgId = headers["svix-id"];
  const timestamp = headers["svix-timestamp"];
  const signatureHeader = headers["svix-signature"];

  if (!msgId || !timestamp || !signatureHeader) {
    throw new Error("Missing Svix webhook headers");
  }

  const timestampSeconds = Number.parseInt(timestamp, 10);
  if (!Number.isFinite(timestampSeconds)) {
    throw new Error("Invalid svix-timestamp");
  }

  const ageSeconds = Math.abs(Math.floor(Date.now() / 1000) - timestampSeconds);
  if (ageSeconds > WEBHOOK_TOLERANCE_SECONDS) {
    throw new Error("Webhook timestamp outside tolerance window");
  }

  const signedContent = `${msgId}.${timestamp}.${payload}`;
  const expectedSignature = createHmac("sha256", decodeWebhookSecret(secret))
    .update(signedContent)
    .digest("base64");

  if (!signaturesMatch(expectedSignature, parseSignatures(signatureHeader))) {
    throw new Error("Invalid webhook signature");
  }

  return JSON.parse(payload) as ResendWebhookEvent;
}

/** Test helper — sign a payload the same way Svix/Resend does. */
export function signResendWebhookForTest(input: {
  payload: string;
  secret: string;
  msgId: string;
  timestamp: string;
}): ResendWebhookHeaders {
  const signedContent = `${input.msgId}.${input.timestamp}.${input.payload}`;
  const signature = createHmac("sha256", decodeWebhookSecret(input.secret))
    .update(signedContent)
    .digest("base64");

  return {
    "svix-id": input.msgId,
    "svix-timestamp": input.timestamp,
    "svix-signature": `v1,${signature}`,
  };
}
