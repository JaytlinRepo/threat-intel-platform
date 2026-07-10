import { normalizePhoneNumber } from "@/lib/auth/phone";

export type ContactInputKind = "email" | "phone";

export function parseContactInput(raw: string): { kind: ContactInputKind; value: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error("Enter your email or phone number");
  }
  if (trimmed.includes("@")) {
    const email = trimmed.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("Enter a valid email address");
    }
    return { kind: "email", value: email };
  }
  return { kind: "phone", value: normalizePhoneNumber(trimmed) };
}
