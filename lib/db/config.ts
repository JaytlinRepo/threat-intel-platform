/** True when DATABASE_URL is set — safe to import from client components (no Prisma/pg). */
export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}
