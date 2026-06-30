import { NextResponse } from "next/server";

const FORWARD_HEADERS = [
  "authorization",
  "cookie",
  "x-tip-user-id",
  "content-type",
  "x-cron-secret",
] as const;

/** Proxy a request to the Azure-hosted API tier (same route path, shared auth cookies). */
export async function proxyPersistenceRequest(
  request: Request,
  targetUrl: string,
  init?: RequestInit
): Promise<NextResponse> {
  const headers = new Headers();
  for (const name of FORWARD_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  const secret = process.env.PERSISTENCE_API_SECRET?.trim();
  if (secret) {
    headers.set("x-persistence-api-secret", secret);
  }

  const method = init?.method ?? request.method;
  const body =
    init?.body ??
    (method === "GET" || method === "HEAD" ? undefined : await request.text());

  const upstream = await fetch(targetUrl, {
    method,
    headers,
    body,
    redirect: "manual",
  });

  const responseHeaders = new Headers(upstream.headers);
  responseHeaders.delete("content-encoding");
  responseHeaders.delete("content-length");

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
}
