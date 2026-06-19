import { NextResponse } from "next/server";

export function apiError(status: number, code: string, message: string): NextResponse {
  return NextResponse.json({ error: { code, message } }, { status });
}

export function apiUnauthorized(message = "Invalid or missing API key"): NextResponse {
  return apiError(401, "unauthorized", message);
}

export function apiForbidden(message = "Permission denied"): NextResponse {
  return apiError(403, "forbidden", message);
}

export function apiNotFound(message = "Not found"): NextResponse {
  return apiError(404, "not_found", message);
}

export function apiServiceUnavailable(message: string): NextResponse {
  return apiError(503, "service_unavailable", message);
}
