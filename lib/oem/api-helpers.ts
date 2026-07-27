/**
 * Shared helpers for OEM API routes: auth (incl. sandbox), usage headers, idempotency.
 */

import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { resolveApiAuth } from "@/lib/api/resolve-auth";
import { apiTooManyRequests, apiUnauthorized } from "@/lib/api/errors";
import type { ApiAuthContext } from "@/lib/api/types";
import { checkApiRateLimit } from "@/lib/api/rate-limit";
import { getDb } from "@/lib/db/transaction-context";
import { withTenantContext } from "@/lib/db/tenant-context";
import {
  OEM_FEATURES,
  isOemProductKind,
  normalizeOemPlan,
  type OemPlan,
} from "./plans";
import {
  buildOemUsageSnapshot,
  oemUsageHeaders,
  recordOemUniqueObservable,
} from "./metering";
import {
  getIdempotentResponse,
  putIdempotentResponse,
} from "./idempotency";

const TEST_PREFIX = "pk_test_";

export function isOemSandboxToken(token: string | null): boolean {
  return Boolean(
    token?.startsWith(TEST_PREFIX) && (token?.length ?? 0) >= TEST_PREFIX.length + 12
  );
}

export function parseBearer(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim();
  return token || null;
}

/** Sandbox partition from full-token hash — not attacker-chosen contiguous bytes. */
export function sandboxTenantIdForToken(token: string): string {
  const digest = createHash("sha256").update(token).digest("hex").slice(0, 24);
  return `tenant_sandbox_${digest}`;
}

export function sandboxAuthContext(token: string): ApiAuthContext & {
  oemPlan: OemPlan;
  sandbox: true;
} {
  const tenantId = sandboxTenantIdForToken(token);
  return {
    tenantId,
    userId: "user_sandbox",
    role: "developer",
    keyId: `pak_${tenantId}`,
    canRead: true,
    canEdit: true,
    canSubmitIndicators: true,
    qualityScore: undefined,
    oemPlan: "developer",
    sandbox: true,
  };
}

export type OemAuthContext = ApiAuthContext & {
  oemPlan: OemPlan;
  sandbox: boolean;
};

async function resolveOemPlanForTenant(tenantId: string): Promise<OemPlan> {
  return withTenantContext(tenantId, async () => {
    const row = await getDb().tenant.findFirst({
      where: { id: tenantId },
      select: { productKind: true, features: true, idePlan: true },
    });
    if (!row) return "developer";
    const features =
      row.features && typeof row.features === "object" && !Array.isArray(row.features)
        ? (row.features as Record<string, unknown>)
        : {};
    if (typeof features.oemPlan === "string") {
      return normalizeOemPlan(features.oemPlan);
    }
    if (isOemProductKind(row.productKind)) {
      return normalizeOemPlan(row.idePlan);
    }
    return "build";
  });
}

export async function resolveOemAuth(
  request: Request
): Promise<OemAuthContext | NextResponse> {
  const token = parseBearer(request);
  if (isOemSandboxToken(token)) {
    if (!checkApiRateLimit(`oem_sandbox:${createHash("sha256").update(token!).digest("hex").slice(0, 24)}`)) {
      return apiTooManyRequests("Sandbox rate limit exceeded. Retry after a minute.");
    }
    return sandboxAuthContext(token!);
  }

  const auth = await resolveApiAuth(request, "indicator.read");
  if (auth instanceof NextResponse) return auth;

  const oemPlan = await resolveOemPlanForTenant(auth.tenantId);
  return { ...auth, oemPlan, sandbox: false };
}

export async function withOemUsageHeaders(
  response: NextResponse,
  auth: OemAuthContext,
  type?: string,
  value?: string
): Promise<NextResponse> {
  if (auth.sandbox) {
    response.headers.set("X-Intellescope-Sandbox", "1");
    return response;
  }
  // When recording a unique observable, recordOemUniqueObservable already
  // returns a fresh snapshot (its own COUNT) — so only run the standalone
  // buildOemUsageSnapshot COUNT on the non-metered path to avoid a wasted query.
  const snapshot =
    type && value
      ? (
          await recordOemUniqueObservable({
            tenantId: auth.tenantId,
            plan: auth.oemPlan,
            type,
            value,
          })
        ).snapshot
      : await buildOemUsageSnapshot({
          tenantId: auth.tenantId,
          plan: auth.oemPlan,
        });
  for (const [key, val] of Object.entries(oemUsageHeaders(snapshot))) {
    response.headers.set(key, val);
  }
  return response;
}

export function attributionRequiredFor(auth: OemAuthContext): boolean {
  return OEM_FEATURES[auth.oemPlan].attributionRequired;
}

export function readIdempotencyKey(request: Request): string | null {
  return request.headers.get("idempotency-key")?.trim() || null;
}

export async function tryIdempotentReplay(
  auth: OemAuthContext,
  idempotencyKey: string | null
): Promise<NextResponse | null> {
  if (!idempotencyKey || auth.sandbox) return null;
  const hit = await getIdempotentResponse(auth.tenantId, idempotencyKey);
  if (!hit) return null;
  return NextResponse.json(hit.body, { status: hit.status });
}

export async function saveIdempotent(
  auth: OemAuthContext,
  idempotencyKey: string | null,
  status: number,
  body: unknown
): Promise<void> {
  if (!idempotencyKey || auth.sandbox) return;
  await putIdempotentResponse(auth.tenantId, idempotencyKey, status, body);
}

export { apiUnauthorized };
