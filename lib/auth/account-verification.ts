/** Lookup account verification — email or phone satisfies the gate. */

export function isLookupAccountVerified(input: {
  emailVerifiedAt?: Date | null;
  phoneVerifiedAt?: Date | null;
}): boolean {
  return Boolean(input.emailVerifiedAt || input.phoneVerifiedAt);
}
