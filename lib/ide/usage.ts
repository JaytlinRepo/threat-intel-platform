import { createHash, randomBytes } from "node:crypto";
import { cache as reactCache } from "react";
import { Prisma } from "@prisma/client";
import { getDb } from "@/lib/db/transaction-context";
import { withAuthLookupContext, withTenantContext } from "@/lib/db/tenant-context";
import {
  overageUnitsFromIncrement,
  parseEnterpriseBillingFeatures,
} from "@/lib/ops/enterprise-billing-features";
import {
  enterpriseIncludedUnits,
  enterpriseUsageIsSoftCapped,
  overageKindForUsage,
  type EnterpriseTier,
} from "@/lib/stripe/enterprise-pricing";
import { reportEnterpriseOverageMeterEvent } from "@/lib/stripe/enterprise-meter";
import type { IdePlan, UsageKind } from "./plans";
import {
  buildUsageSummary,
  currentUsagePeriodStart,
  isSharedUsageKind,
  monthlyQuotaExceeded,
  monthlyUsagePeriodStart,
  quotaExceeded,
  sharedUsageUsed,
  startOfUtcDay,
  usagePeriodStartForPlan,
  type UsageSummary,
} from "./usage-math";
import { normalizeIdePlan, quotaIsMonthlyPaced } from "./plans";
import { isLookupAccountVerified } from "@/lib/auth/account-verification";

export type { UsageSummary } from "./usage-math";

export class UsageLimitError extends Error {
  readonly kind: UsageKind;

  constructor(message: string, kind: UsageKind) {
    super(message);
    this.name = "UsageLimitError";
    this.kind = kind;
  }
}

export function isUsageLimitError(error: unknown): error is UsageLimitError {
  return error instanceof UsageLimitError;
}

/** React.cache under Next; identity in vitest (stock React 18 has no cache). */
function requestCache<T extends (...args: never[]) => Promise<unknown>>(fn: T): T {
  if (typeof reactCache === "function") return reactCache(fn) as T;
  return fn;
}

type IdeTenantContext = {
  tenantId: string;
  userId: string;
  plan: IdePlan;
  productKind: string;
  emailVerifiedAt: Date | null;
  phoneVerifiedAt: Date | null;
  accountVerified: boolean;
  usagePeriodStart: Date;
  stripeCustomerId: string | null;
  enterpriseTier: EnterpriseTier | null;
  enterpriseSeats: number | null;
};

/** Per-request memo — lookup actions call this repeatedly for one immutable fact. */
export const getIdeTenantContext = requestCache(async function getIdeTenantContext(
  userId: string
): Promise<IdeTenantContext | null> {
  return withAuthLookupContext(userId, async () => {
    const user = await getDb().user.findFirst({
      where: { id: userId },
      select: {
        id: true,
        tenantId: true,
        emailVerifiedAt: true,
        phoneVerifiedAt: true,
        tenant: {
          select: {
            productKind: true,
            idePlan: true,
            usagePeriodStart: true,
            stripeCustomerId: true,
            features: true,
          },
        },
      },
    });
    if (!user?.tenant) return null;
    const periodStart =
      user.tenant.usagePeriodStart ?? currentUsagePeriodStart();
    const billing = parseEnterpriseBillingFeatures(user.tenant.features);
    const stripeFromFeatures = billing?.stripeCustomerId ?? null;
    return {
      tenantId: user.tenantId,
      userId: user.id,
      plan: normalizeIdePlan(user.tenant.idePlan ?? billing?.tier),
      productKind: user.tenant.productKind,
      emailVerifiedAt: user.emailVerifiedAt,
      phoneVerifiedAt: user.phoneVerifiedAt,
      accountVerified: isLookupAccountVerified(user),
      usagePeriodStart: periodStart,
      stripeCustomerId: user.tenant.stripeCustomerId ?? stripeFromFeatures,
      enterpriseTier: billing?.tier ?? null,
      enterpriseSeats: billing?.seats ?? null,
    };
  });
});

function rowsToUsage(
  rows: Array<{ kind: string; _sum: { quantity: number | null } }>
): Record<UsageKind, number> {
  const used: Record<string, number> = {};
  for (const row of rows) {
    used[row.kind] = row._sum.quantity ?? 0;
  }
  return {
    lookup: used.lookup ?? 0,
    brief: used.brief ?? 0,
    report: used.report ?? 0,
    agent_message: used.agent_message ?? 0,
    bulk_row: used.bulk_row ?? 0,
    manual_refresh: used.manual_refresh ?? 0,
    plan_change: used.plan_change ?? 0,
  };
}

export async function countUsageInPeriod(
  tenantId: string,
  userId: string,
  periodStart: Date
): Promise<Record<UsageKind, number>> {
  return withTenantContext(tenantId, async () => {
    const rows = await getDb().usageEvent.groupBy({
      by: ["kind"],
      where: {
        tenantId,
        userId,
        createdAt: { gte: periodStart },
      },
      _sum: { quantity: true },
    });
    return rowsToUsage(rows);
  });
}

/** Tenant-wide pool for Enterprise soft allotments (all seats / users). */
export async function countTenantUsageInPeriod(
  tenantId: string,
  periodStart: Date
): Promise<Record<UsageKind, number>> {
  return withTenantContext(tenantId, async () => {
    const rows = await getDb().usageEvent.groupBy({
      by: ["kind"],
      where: {
        tenantId,
        createdAt: { gte: periodStart },
      },
      _sum: { quantity: true },
    });
    return rowsToUsage(rows);
  });
}

export async function getUsageSummaryForUser(userId: string): Promise<UsageSummary | null> {
  const ctx = await getIdeTenantContext(userId);
  if (!ctx) return null;
  const dayStart = startOfUtcDay();
  const monthStart = monthlyUsagePeriodStart(ctx.usagePeriodStart);
  const windowStart = usagePeriodStartForPlan(ctx.plan, ctx.usagePeriodStart);
  const count =
    enterpriseUsageIsSoftCapped(ctx.productKind)
      ? (start: Date) => countTenantUsageInPeriod(ctx.tenantId, start)
      : (start: Date) => countUsageInPeriod(ctx.tenantId, ctx.userId, start);

  const [windowUsed, dailyUsed, monthlyUsed] = await Promise.all([
    count(windowStart),
    count(dayStart),
    count(monthStart),
  ]);

  return buildUsageSummary({
    plan: ctx.plan,
    periodStart: windowStart,
    used: windowUsed,
    dailyUsed,
    monthlyUsed,
  });
}

export async function assertUsageAllowed(
  userId: string,
  kind: UsageKind,
  quantity = 1
): Promise<{ tenantId: string; plan: IdePlan }> {
  const ctx = await getIdeTenantContext(userId);
  if (!ctx) throw new Error("Account not found");

  if (enterpriseUsageIsSoftCapped(ctx.productKind)) {
    // Soft-cap: never block — overage is billed after recordUsageEvent.
    const tier = ctx.enterpriseTier ?? (ctx.plan === "max" ? "max" : "pro");
    return { tenantId: ctx.tenantId, plan: tier };
  }

  if (ctx.productKind !== "analyst_ide") {
    throw new Error("This action is only available on Lookup accounts");
  }
  if (!ctx.accountVerified) {
    throw new Error("Verify your email or phone before running lookups");
  }
  const label =
    kind === "agent_message"
      ? "agent token"
      : kind === "manual_refresh"
        ? "manual refresh"
        : isSharedUsageKind(kind)
          ? "usage"
          : kind.replace(/_/g, " ");

  const dayStart = usagePeriodStartForPlan(ctx.plan, ctx.usagePeriodStart);
  const dayUsed = await countUsageInPeriod(ctx.tenantId, ctx.userId, dayStart);
  if (quotaExceeded(ctx.plan, kind, dayUsed, quantity)) {
    throw new UsageLimitError(
      `Daily ${label} limit reached on the ${ctx.plan} plan — resets tomorrow (UTC), or upgrade to continue.`,
      kind
    );
  }

  if (quotaIsMonthlyPaced(ctx.plan, kind)) {
    const monthStart = monthlyUsagePeriodStart(ctx.usagePeriodStart);
    const monthUsed = await countUsageInPeriod(ctx.tenantId, ctx.userId, monthStart);
    if (monthlyQuotaExceeded(ctx.plan, kind, monthUsed, quantity)) {
      throw new UsageLimitError(
        `Monthly ${label} limit reached on the ${ctx.plan} plan — resets next billing period, or upgrade to continue.`,
        kind
      );
    }
  }

  return { tenantId: ctx.tenantId, plan: ctx.plan };
}

/**
 * Groups the check and the record in one transaction; the bulk fan-out race is
 * closed by prepaid consumption upfront. Not serializable — simultaneous single
 * lookups can still overshoot by the concurrency count.
 */
export async function consumeUsageAllowance(
  userId: string,
  kind: UsageKind,
  quantity = 1,
  metadata?: Record<string, unknown>
): Promise<{ tenantId: string; plan: IdePlan }> {
  const ctx = await getIdeTenantContext(userId);
  if (!ctx) throw new Error("Account not found");

  if (enterpriseUsageIsSoftCapped(ctx.productKind)) {
    const tier = ctx.enterpriseTier ?? (ctx.plan === "max" ? "max" : "pro");
    await recordUsageEvent({
      tenantId: ctx.tenantId,
      userId,
      kind,
      quantity,
      metadata,
      plan: tier,
    });
    return { tenantId: ctx.tenantId, plan: tier };
  }

  if (ctx.productKind !== "analyst_ide") {
    throw new Error("This action is only available on Lookup accounts");
  }
  if (!ctx.accountVerified) {
    throw new Error("Verify your email or phone before running lookups");
  }

  const qty = Math.max(0, Math.floor(quantity));
  if (qty === 0) {
    return { tenantId: ctx.tenantId, plan: ctx.plan };
  }

  const label =
    kind === "agent_message"
      ? "agent token"
      : kind === "manual_refresh"
        ? "manual refresh"
        : isSharedUsageKind(kind)
          ? "usage"
          : kind.replace(/_/g, " ");

  const dayStart = usagePeriodStartForPlan(ctx.plan, ctx.usagePeriodStart);

  await withTenantContext(ctx.tenantId, async () => {
    const dayUsed = await countUsageInPeriod(ctx.tenantId, ctx.userId, dayStart);
    if (quotaExceeded(ctx.plan, kind, dayUsed, qty)) {
      throw new UsageLimitError(
        `Daily ${label} limit reached on the ${ctx.plan} plan — resets tomorrow (UTC), or upgrade to continue.`,
        kind
      );
    }
    if (quotaIsMonthlyPaced(ctx.plan, kind)) {
      const monthStart = monthlyUsagePeriodStart(ctx.usagePeriodStart);
      const monthUsed = await countUsageInPeriod(ctx.tenantId, ctx.userId, monthStart);
      if (monthlyQuotaExceeded(ctx.plan, kind, monthUsed, qty)) {
        throw new UsageLimitError(
          `Monthly ${label} limit reached on the ${ctx.plan} plan — resets next billing period, or upgrade to continue.`,
          kind
        );
      }
    }

    const agentQuantity = kind === "agent_message" ? 1 : qty;
    await getDb().usageEvent.create({
      data: {
        tenantId: ctx.tenantId,
        userId: ctx.userId,
        kind,
        quantity: agentQuantity,
        metadata: metadata ? (metadata as Prisma.InputJsonValue) : undefined,
      },
    });
  });

  return { tenantId: ctx.tenantId, plan: ctx.plan };
}

async function maybeReportEnterpriseOverage(input: {
  tenantId: string;
  userId: string;
  kind: UsageKind;
  quantity: number;
  usageEventId: string;
}): Promise<void> {
  const ctx = await getIdeTenantContext(input.userId);
  if (!ctx || !enterpriseUsageIsSoftCapped(ctx.productKind)) return;

  const overageKind = overageKindForUsage(input.kind);
  if (!overageKind) return;

  const seats = ctx.enterpriseSeats ?? 1;
  const tier = ctx.enterpriseTier ?? (ctx.plan === "max" ? "max" : "pro");
  const stripeCustomerId = ctx.stripeCustomerId;
  if (!stripeCustomerId) {
    console.warn("[enterprise] overage skipped — no Stripe customer", {
      tenantId: input.tenantId,
      kind: input.kind,
    });
    return;
  }

  // Platform pools are monthly (lookups) or soft monthly allotments (other meters).
  const periodStart = monthlyUsagePeriodStart(ctx.usagePeriodStart);
  const periodUsed = await countTenantUsageInPeriod(input.tenantId, periodStart);
  const usedAfter = isSharedUsageKind(input.kind)
    ? sharedUsageUsed(periodUsed)
    : periodUsed[input.kind] ?? 0;
  const usedBefore = usedAfter - input.quantity;
  const included = enterpriseIncludedUnits(
    tier,
    seats,
    isSharedUsageKind(input.kind) ? "lookup" : input.kind
  );
  const overageQty = overageUnitsFromIncrement(included, usedBefore, input.quantity);
  if (overageQty <= 0) return;

  await reportEnterpriseOverageMeterEvent({
    stripeCustomerId,
    kind: overageKind,
    quantity: overageQty,
    tenantId: input.tenantId,
    idempotencyKey: `ue_${input.usageEventId}_${overageKind}`,
  });
}

export async function recordUsageEvent(input: {
  tenantId: string;
  userId: string;
  kind: UsageKind;
  quantity?: number;
  metadata?: Record<string, unknown>;
  plan?: IdePlan;
}): Promise<void> {
  // Agent turns are 1 unit each in the shared Usage pool. Never store raw
  // LLM token counts as quantity (tokens belong in metadata only).
  const quantity =
    input.kind === "agent_message" ? 1 : Math.max(0, Math.floor(input.quantity ?? 1));

  const usageEventId = await withTenantContext(input.tenantId, async () => {
    const row = await getDb().usageEvent.create({
      data: {
        tenantId: input.tenantId,
        userId: input.userId,
        kind: input.kind,
        quantity,
        metadata: input.metadata ? (input.metadata as Prisma.InputJsonValue) : undefined,
      },
      select: { id: true },
    });
    return row.id;
  });

  try {
    await maybeReportEnterpriseOverage({
      tenantId: input.tenantId,
      userId: input.userId,
      kind: input.kind,
      quantity,
      usageEventId,
    });
  } catch (err) {
    console.error("[enterprise] overage report failed", err);
  }

  // Best-effort usage warning emails (opt-in). Never block metering.
  try {
    const { maybeNotifyLookupUsageWarning } = await import(
      "@/lib/ide/lookup-customer-notifications"
    );
    const ctx = await getIdeTenantContext(input.userId);
    if (!ctx || ctx.productKind !== "analyst_ide") return;
    const dayStart = usagePeriodStartForPlan(ctx.plan, ctx.usagePeriodStart);
    const usedByKind = await countUsageInPeriod(ctx.tenantId, ctx.userId, dayStart);
    await maybeNotifyLookupUsageWarning({
      tenantId: input.tenantId,
      userId: input.userId,
      plan: input.plan ?? ctx.plan,
      kind: input.kind,
      usedByKind,
    });
  } catch (err) {
    console.error("[lookup] usage warning email failed", err);
  }
}

export function hashVerificationToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function generateVerificationToken(): string {
  return randomBytes(32).toString("hex");
}
