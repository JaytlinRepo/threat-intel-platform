/** Phone numbers for Lookup signup and recovery. Stored as E.164. */

import {
  callingCodeByIso,
  DEFAULT_CALLING_ISO,
} from "./calling-codes";

export const PHONE_INPUT_HINT = "Choose your country, then enter the local number.";
export const PHONE_INVALID_MESSAGE = "Enter a valid phone number.";
export const PHONE_REQUIRED_MESSAGE = "Phone number is required";

export function nationalPhoneDigits(raw: string, maxLength: number): string {
  return raw.replace(/\D/g, "").slice(0, maxLength);
}

export function usPhoneInputDigits(raw: string): string {
  return nationalPhoneDigits(raw, 10);
}

export function composeE164(countryIso: string, nationalRaw: string): string {
  const country = callingCodeByIso(countryIso || DEFAULT_CALLING_ISO);
  let national = nationalRaw.replace(/\D/g, "");
  if (!national) {
    throw new Error(PHONE_REQUIRED_MESSAGE);
  }
  if (country.dial !== "1" && national.startsWith("0")) {
    national = national.slice(1);
  }
  if (country.exact && national.length !== country.nationalLength) {
    throw new Error(PHONE_INVALID_MESSAGE);
  }
  if (national.length < 6 || national.length > country.nationalLength) {
    throw new Error(PHONE_INVALID_MESSAGE);
  }
  const combined = `${country.dial}${national}`;
  if (combined.length > 15) {
    throw new Error(PHONE_INVALID_MESSAGE);
  }
  return `+${combined}`;
}

export function normalizePhoneNumber(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error(PHONE_REQUIRED_MESSAGE);
  }

  if (trimmed.startsWith("+")) {
    const digits = trimmed.slice(1).replace(/\D/g, "");
    if (digits.length < 8 || digits.length > 15) {
      throw new Error(PHONE_INVALID_MESSAGE);
    }
    return `+${digits}`;
  }

  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 10) {
    return `+1${digits}`;
  }
  if (digits.length === 11 && digits.startsWith("1")) {
    return `+${digits}`;
  }

  throw new Error(PHONE_INVALID_MESSAGE);
}

export function maskPhoneNumber(e164: string): string {
  const digits = e164.replace(/\D/g, "");
  if (digits.length < 4) return e164;
  return `${e164.slice(0, Math.max(2, e164.length - 6))}•••${digits.slice(-2)}`;
}
