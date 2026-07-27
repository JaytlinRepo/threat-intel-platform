/**
 * Unique-observable metering for OEM tiers — durable for live tenants.
 * Sandbox uses in-process sets (not billed).
 */

import { Prisma } from "@prisma/client";
import { getDb } from "@/lib/db/transaction-context";
import { withTenantContext } from "@/lib/db/tenant-context";
import {
  OEM_OVERAGE_USD,
  OEM_UNIQUE_OBSERVABLES_MONTHLY,
  normalizeOemPlan,
  type OemPlan,
} from "./plans";
import { normalizeObservableKey } from "./canonicalize";

export interface OemUsageSnapshot {
  plan: OemPlan;
  periodStart: string;
  periodEnd: string;
  uniqueUsed: number;
  uniqueLimit: number;
  uniqueRemaining: number | null;
  overageUnits: number;
  overageUsdPerUnit: number | null;
  softCapped: true;
  alertAt80: boolean;
  alertAt100: boolean;
}

const sandboxHits = new Map<string, Set<string>>();

export function resetOemUniqueMeterForTests(): void {
  sandboxHits.clear();
}

export function oemBillingMonthKey(now = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function oemPeriodBounds(now = new Date()): { start: Date; end: Date } {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return { start, end };
}

function sandboxBucketKey(tenantId: string, now = new Date()): string {
  return `${tenantId}|${oemBillingMonthKey(now)}`;
}

function isSandboxTenant(tenantId: string): boolean {
  return tenantId.startsWith("tenant_sandbox_");
}

export { normalizeObservableKey };

function snapshotFromUsed(
  plan: OemPlan,
  used: number,
  now: Date
): OemUsageSnapshot {
  const { start, end } = oemPeriodBounds(now);
  const limit = OEM_UNIQUE_OBSERVABLES_MONTHLY[plan];
  const remaining = Number.isFinite(limit) ? Math.max(0, limit - used) : null;
  const overageUnits = Number.isFinite(limit) ? Math.max(0, used - limit) : 0;
  const ratio = Number.isFinite(limit) && limit > 0 ? used / limit : 0;
  return {
    plan,
    periodStart: start.toISOString(),
    periodEnd: end.toISOString(),
    uniqueUsed: used,
    uniqueLimit: limit,
    uniqueRemaining: remaining,
    overageUnits,
    overageUsdPerUnit: OEM_OVERAGE_USD[plan],
    softCapped: true,
    alertAt80: ratio >= 0.8,
    alertAt100: ratio >= 1,
  };
}

export async function recordOemUniqueObservable(input: {
  tenantId: string;
  plan: OemPlan;
  type: string;
  value: string;
  now?: Date;
}): Promise<{ isNewUnique: boolean; snapshot: OemUsageSnapshot }> {
  const now = input.now ?? new Date();
  const plan = normalizeOemPlan(input.plan);
  const obs = normalizeObservableKey(input.type, input.value);

  if (isSandboxTenant(input.tenantId)) {
    const key = sandboxBucketKey(input.tenantId, now);
    let set = sandboxHits.get(key);
    if (!set) {
      set = new Set();
      sandboxHits.set(key, set);
    }
    const isNewUnique = !set.has(obs);
    if (isNewUnique) set.add(obs);
    return { isNewUnique, snapshot: snapshotFromUsed(plan, set.size, now) };
  }

  const periodKey = oemBillingMonthKey(now);
  return withTenantContext(input.tenantId, async () => {
    try {
      await getDb().oemUniqueObservable.create({
        data: {
          tenantId: input.tenantId,
          periodKey,
          observableKey: obs,
        },
      });
      const used = await getDb().oemUniqueObservable.count({
        where: { tenantId: input.tenantId, periodKey },
      });
      return { isNewUnique: true, snapshot: snapshotFromUsed(plan, used, now) };
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        const used = await getDb().oemUniqueObservable.count({
          where: { tenantId: input.tenantId, periodKey },
        });
        return { isNewUnique: false, snapshot: snapshotFromUsed(plan, used, now) };
      }
      throw err;
    }
  });
}

export async function buildOemUsageSnapshot(input: {
  tenantId: string;
  plan: OemPlan;
  now?: Date;
}): Promise<OemUsageSnapshot> {
  const plan = normalizeOemPlan(input.plan);
  const now = input.now ?? new Date();

  if (isSandboxTenant(input.tenantId)) {
    const used = sandboxHits.get(sandboxBucketKey(input.tenantId, now))?.size ?? 0;
    return snapshotFromUsed(plan, used, now);
  }

  const periodKey = oemBillingMonthKey(now);
  return withTenantContext(input.tenantId, async () => {
    const used = await getDb().oemUniqueObservable.count({
      where: { tenantId: input.tenantId, periodKey },
    });
    return snapshotFromUsed(plan, used, now);
  });
}

export function oemUsageHeaders(snapshot: OemUsageSnapshot): Record<string, string> {
  const headers: Record<string, string> = {
    "X-Intellescope-Usage-Plan": snapshot.plan,
    "X-Intellescope-Usage-Unique-Used": String(snapshot.uniqueUsed),
    "X-Intellescope-Usage-Unique-Limit": Number.isFinite(snapshot.uniqueLimit)
      ? String(snapshot.uniqueLimit)
      : "unlimited",
    "X-Intellescope-Usage-Period-End": snapshot.periodEnd,
    "X-Intellescope-Usage-Soft-Cap": "1",
  };
  if (snapshot.uniqueRemaining != null) {
    headers["X-Intellescope-Usage-Unique-Remaining"] = String(snapshot.uniqueRemaining);
  }
  if (snapshot.alertAt80) {
    headers["X-Intellescope-Usage-Alert"] = snapshot.alertAt100 ? "100" : "80";
  }
  return headers;
}
