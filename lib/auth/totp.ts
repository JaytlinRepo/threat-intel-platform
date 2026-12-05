/**
 * RFC 6238 TOTP (HMAC-SHA1, 6 digits, 30s) for password-login MFA.
 * No extra dependency — Node crypto only.
 */

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { BRAND_NAME } from "@/lib/brand-constants";

export const TOTP_PERIOD_SECONDS = 30;
export const TOTP_DIGITS = 6;
export const TOTP_WINDOW_STEPS = 1;
export const TOTP_SECRET_BYTES = 20;

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function encodeBase32(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

export function decodeBase32(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/=+$/g, "").replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of cleaned) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index < 0) continue;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(): { bytes: Buffer; base32: string } {
  const bytes = randomBytes(TOTP_SECRET_BYTES);
  return { bytes, base32: encodeBase32(bytes) };
}

export function totpTimeStep(atMs = Date.now()): number {
  return Math.floor(atMs / 1000 / TOTP_PERIOD_SECONDS);
}

function hotp(secret: Buffer, counter: number): string {
  const buffer = Buffer.alloc(8);
  buffer.writeUInt32BE(0, 0);
  buffer.writeUInt32BE(counter >>> 0, 4);
  const hmac = createHmac("sha1", secret).update(buffer).digest();
  const offset = hmac[hmac.length - 1]! & 0x0f;
  const truncated =
    ((hmac[offset]! & 0x7f) << 24) |
    (hmac[offset + 1]! << 16) |
    (hmac[offset + 2]! << 8) |
    hmac[offset + 3]!;
  const mod = 10 ** TOTP_DIGITS;
  return String(truncated % mod).padStart(TOTP_DIGITS, "0");
}

export function totpCode(secret: Buffer, atMs = Date.now()): string {
  return hotp(secret, totpTimeStep(atMs));
}

export function verifyTotpCode(
  secret: Buffer,
  code: string,
  atMs = Date.now(),
  lastUsedStep?: number | null
): { ok: boolean; step: number } {
  const trimmed = code.trim().replace(/\s/g, "");
  if (!/^\d{6}$/.test(trimmed)) return { ok: false, step: totpTimeStep(atMs) };
  const current = totpTimeStep(atMs);
  const presented = Buffer.from(trimmed, "utf8");
  for (let delta = -TOTP_WINDOW_STEPS; delta <= TOTP_WINDOW_STEPS; delta += 1) {
    const step = current + delta;
    if (lastUsedStep != null && step <= lastUsedStep) continue;
    const candidate = Buffer.from(hotp(secret, step), "utf8");
    if (candidate.length === presented.length && timingSafeEqual(candidate, presented)) {
      return { ok: true, step };
    }
  }
  return { ok: false, step: current };
}

export function formatTotpSecret(base32: string): string {
  return base32.replace(/(.{4})/g, "$1 ").trim();
}

export function totpOtpauthUrl(input: { email: string; secretBase32: string }): string {
  const issuer = encodeURIComponent(BRAND_NAME);
  const account = encodeURIComponent(input.email.trim());
  const secret = encodeURIComponent(input.secretBase32.replace(/\s/g, ""));
  return `otpauth://totp/${issuer}:${account}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_PERIOD_SECONDS}`;
}
