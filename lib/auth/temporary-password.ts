import { randomInt } from "node:crypto";

// Ambiguous glyphs (0/O, 1/l/I) removed so a temp password is safe to read aloud.
const LOWER = "abcdefghijkmnpqrstuvwxyz";
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const ALPHABET = LOWER + UPPER + DIGITS;
const DEFAULT_LENGTH = 16;

/** Random temporary password that satisfies passwordStrengthError (letter + number, length). */
export function generateTemporaryPassword(length: number = DEFAULT_LENGTH): string {
  const chars: string[] = [
    LOWER[randomInt(LOWER.length)]!,
    UPPER[randomInt(UPPER.length)]!,
    DIGITS[randomInt(DIGITS.length)]!,
  ];
  while (chars.length < length) {
    chars.push(ALPHABET[randomInt(ALPHABET.length)]!);
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join("");
}
