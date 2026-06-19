/** Copy Cloudflare Worker bindings into process.env for Prisma and job code. */
export function applyWorkerEnv(env: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(env)) {
    if (typeof value === "string" && value.length > 0) {
      process.env[key] = value;
    }
  }
}
