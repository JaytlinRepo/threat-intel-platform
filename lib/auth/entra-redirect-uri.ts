/** OAuth redirect URI to register in the Entra app registration. */
export function entraRedirectUri(baseUrl: string): string {
  return `${baseUrl.replace(/\/$/, "")}/api/auth/callback/azure-ad`;
}

export function appBaseUrl(): string {
  return (
    process.env.NEXTAUTH_URL?.trim() ||
    process.env.AUTH_URL?.trim() ||
    "http://localhost:3001"
  );
}
