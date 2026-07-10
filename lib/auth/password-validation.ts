const MIN_PASSWORD_LENGTH = 12;

/** Returns an error message if the password is too weak, else null. */
export function passwordStrengthError(plain: string): string | null {
  if (plain.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  const hasLetter = /[a-zA-Z]/.test(plain);
  const hasNumber = /[0-9]/.test(plain);
  if (!hasLetter || !hasNumber) {
    return "Password must contain at least one letter and one number.";
  }
  return null;
}

export function confirmPasswordError(
  password: string,
  confirmPassword: string
): string | null {
  if (password !== confirmPassword) {
    return "Passwords do not match.";
  }
  return null;
}
