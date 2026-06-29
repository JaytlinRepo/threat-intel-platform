/** Session signing secret — NextAuth accepts either env name. */
export function getAuthSecret(): string | undefined {
  const raw = process.env.AUTH_SECRET?.trim() || process.env.NEXTAUTH_SECRET?.trim();
  return raw || undefined;
}
