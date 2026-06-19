export function entraAuthConfigured(): boolean {
  return Boolean(
    process.env.ENTRA_CLIENT_ID?.trim() &&
      process.env.ENTRA_CLIENT_SECRET?.trim() &&
      process.env.ENTRA_TENANT_ID?.trim() &&
      process.env.AUTH_SECRET?.trim()
  );
}
