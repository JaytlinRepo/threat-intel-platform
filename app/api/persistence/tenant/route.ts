import { NextResponse } from "next/server";
import { proxyPersistenceRequest } from "@/lib/persistence/remote/proxy-request";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const apiUrl = process.env.PERSISTENCE_API_URL?.trim();
  if (apiUrl) {
    return proxyPersistenceRequest(
      request,
      `${apiUrl.replace(/\/$/, "")}/api/persistence/tenant`
    );
  }

  // Cloudflare Worker builds have no Postgres. Never use this branch on Azure
  // just because CLOUDFLARE_WORKER_BUILD was inlined at build time — only when
  // there is genuinely no database URL to hydrate from.
  if (
    process.env.CLOUDFLARE_WORKER_BUILD === "1" &&
    !process.env.DATABASE_URL?.trim()
  ) {
    return NextResponse.json(
      {
        enabled: false,
        payload: null,
        reason: "cloudflare_worker_without_database",
      },
      { status: 503 }
    );
  }

  const { handleTenantPersistenceGet } = await import("./tenant-handler");
  return handleTenantPersistenceGet(request);
}
