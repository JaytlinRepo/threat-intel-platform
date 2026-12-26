import { NextResponse } from "next/server";
import {
  apiBadRequest,
  apiForbidden,
  apiTooManyRequests,
} from "@/lib/api/errors";
import { isUsageLimitError } from "@/lib/ide/usage";

export function lookupBulkHttpError(error: unknown): NextResponse {
  if (isUsageLimitError(error)) {
    return apiTooManyRequests(error.message);
  }
  const message = error instanceof Error ? error.message : "Bulk lookup failed";
  if (/requires (Pro|Max|Analyst)/i.test(message)) {
    return apiForbidden(message);
  }
  if (
    /maximum \d+/i.test(message) ||
    /at least one/i.test(message) ||
    /does not contain/i.test(message) ||
    /paste at least/i.test(message)
  ) {
    return apiBadRequest(message);
  }
  return NextResponse.json(
    { error: { code: "lookup_failed", message } },
    { status: 500 }
  );
}
