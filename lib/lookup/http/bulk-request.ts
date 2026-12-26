/**
 * Parse POST /api/lookup/bulk — JSON, CSV/text body, or a multipart list file.
 */

import { resolveBulkLookupValues } from "@/lib/ide/bulk-lookup-input";
import { parseLookupExportFormat } from "@/lib/lookup/bulk-remote";
import type { LookupExportFormat } from "@/lib/ide/lookup-export";

export type LookupBulkHttpParse =
  | { ok: true; values: string[]; exportFormat: LookupExportFormat | null }
  | { ok: false; error: string };

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function fromResolved(
  resolved: ReturnType<typeof resolveBulkLookupValues>,
  exportFormat: LookupExportFormat | null
): LookupBulkHttpParse {
  if (!resolved.ok) return { ok: false, error: resolved.error };
  return { ok: true, values: resolved.values, exportFormat };
}

async function parseJsonBody(request: Request): Promise<LookupBulkHttpParse> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { ok: false, error: "Request body must be valid JSON." };
  }
  const record = asRecord(body);
  return fromResolved(
    resolveBulkLookupValues(record),
    parseLookupExportFormat(record.exportFormat)
  );
}

async function parseMultipartBody(request: Request): Promise<LookupBulkHttpParse> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return { ok: false, error: "Could not read the uploaded list." };
  }

  const exportFormat = parseLookupExportFormat(form.get("exportFormat"));
  const file = form.get("file") ?? form.get("list");
  if (file instanceof File) {
    const text = await file.text();
    return fromResolved(resolveBulkLookupValues({ text }), exportFormat);
  }
  const textField = form.get("text");
  const text = typeof textField === "string" ? textField : "";
  const valuesField = form.get("values");
  let values: unknown;
  if (typeof valuesField === "string" && valuesField.trim()) {
    try {
      values = JSON.parse(valuesField) as unknown;
    } catch {
      values = valuesField.split(/\r?\n/);
    }
  }
  return fromResolved(resolveBulkLookupValues({ values, text }), exportFormat);
}

export async function parseLookupBulkHttpRequest(
  request: Request
): Promise<LookupBulkHttpParse> {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    return parseMultipartBody(request);
  }
  if (contentType.includes("text/plain") || contentType.includes("text/csv")) {
    const text = await request.text();
    const exportFormat = parseLookupExportFormat(
      new URL(request.url).searchParams.get("exportFormat")
    );
    return fromResolved(resolveBulkLookupValues({ text }), exportFormat);
  }
  return parseJsonBody(request);
}
