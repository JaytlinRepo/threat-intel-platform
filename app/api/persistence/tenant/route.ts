import { NextResponse } from "next/server";
import { proxyPersistenceRequest } from "@/lib/persistence/remote/proxy-request";

export async function GET(request: Request) {
  const apiUrl = process.env.PERSISTENCE_API_URL?.trim();
  if (apiUrl) {
    return proxyPersistenceRequest(
      request,
      `${apiUrl.replace(/\/$/, "")}/api/persistence/tenant`
    );
  }

  if (process.env.CLOUDFLARE_WORKER_BUILD === "1") {
    return NextResponse.json({ enabled: false, payload: null });
  }

  const { handleTenantPersistenceGet } = await import("./tenant-handler");
  return handleTenantPersistenceGet(request);
}
