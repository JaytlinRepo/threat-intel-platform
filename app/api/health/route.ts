import { NextResponse } from "next/server";

/**
 * Liveness for Azure Container Apps / uptime monitors.
 * Does not expose secrets or tenant data.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const checks: Record<string, "ok" | "skip" | "fail" | "off"> = {
    app: "ok",
    database: "skip",
    stripe: "skip",
    persistence: "skip",
  };

  try {
    if (process.env.DATABASE_URL?.trim()) {
      const { prisma } = await import("@/lib/db/client");
      await prisma.$queryRaw`SELECT 1`;
      checks.database = "ok";
    }
  } catch {
    checks.database = "fail";
  }

  try {
    const { isPersistenceEnabled } = await import("@/lib/persistence/config");
    checks.persistence = isPersistenceEnabled() ? "ok" : "off";
  } catch {
    checks.persistence = "fail";
  }

  const stripeKey =
    process.env.STRIPE_SECRET_KEY?.trim() ||
    process.env.STRIPE_SECRET_KEY_LIVE?.trim() ||
    process.env.STRIPE_SECRET_KEY_TEST?.trim();
  if (stripeKey) {
    checks.stripe = stripeKey.startsWith("sk_") ? "ok" : "fail";
  }

  const healthy = checks.app === "ok" && checks.database !== "fail";
  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      checks,
      env: process.env.INTELLESCOPE_ENV ?? "unknown",
      time: new Date().toISOString(),
    },
    { status: healthy ? 200 : 503 }
  );
}
