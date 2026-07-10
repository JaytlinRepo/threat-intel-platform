import { createHash, randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { getDb } from "@/lib/db/transaction-context";
import { withAuthLookupContext, withTenantContext } from "@/lib/db/tenant-context";
import type { IdePlan, UsageKind } from "./plans";
import {
  buildUsageSummary,
  currentUsagePeriodStart,
  quotaExceeded,
  usagePeriodStartForPlan,
  usageResetCadence,
  type UsageSummary,
} from "./usage-math";
import { normalizeIdePlan } from "./plans";
import { isLookupAccountVerified } from "@/lib/auth/account-verification";

export type { UsageSummary } from "./usage-math";

export async function getIdeTenantContext(userId: string): Promise<{
  tenantId: string;
  userId: string;
  plan: IdePlan;
  productKind: string;
  emailVerifiedAt: Date | null;
  phoneVerifiedAt: Date | null;
  accountVerified: boolean;
  usagePeriodStart: Date;
} | null> {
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
          },
        },
      },
    });
    if (!user?.tenant) return null;
    const periodStart =
      user.tenant.usagePeriodStart ?? currentUsagePeriodStart();
    return {
      tenantId: user.tenantId,
      userId: user.id,
      plan: normalizeIdePlan(user.tenant.idePlan),
      productKind: user.tenant.productKind,
      emailVerifiedAt: user.emailVerifiedAt,
      phoneVerifiedAt: user.phoneVerifiedAt,
      accountVerified: isLookupAccountVerified(user),
      usagePeriodStart: periodStart,
    };
  });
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
      plan_change: used.plan_change ?? 0,
    };
  });
}

export async function getUsageSummaryForUser(userId: string): Promise<UsageSummary | null> {
  const ctx = await getIdeTenantContext(userId);
  if (!ctx) return null;
  const windowStart = usagePeriodStartForPlan(ctx.plan, ctx.usagePeriodStart);
  const used = await countUsageInPeriod(ctx.tenantId, ctx.userId, windowStart);
  return buildUsageSummary({
    plan: ctx.plan,
    periodStart: windowStart,
    used,
  });
}

export async function assertUsageAllowed(
  userId: string,
  kind: UsageKind,
  quantity = 1
): Promise<{ tenantId: string; plan: IdePlan }> {
  const ctx = await getIdeTenantContext(userId);
  if (!ctx) throw new Error("Account not found");
  if (ctx.productKind !== "analyst_ide") {
    throw new Error("This action is only available on Lookup accounts");
  }
  if (!ctx.accountVerified) {
    throw new Error("Verify your email or phone before running lookups");
  }
  const windowStart = usagePeriodStartForPlan(ctx.plan, ctx.usagePeriodStart);
  const used = await countUsageInPeriod(ctx.tenantId, ctx.userId, windowStart);
  if (quotaExceeded(ctx.plan, kind, used[kind], quantity)) {
    const cadence = usageResetCadence(ctx.plan);
    const resets = cadence === "daily" ? "resets tomorrow (UTC)" : "resets next month";
    throw new Error(
      `${cadence === "daily" ? "Daily" : "Monthly"} ${kind.replace(/_/g, " ")} limit reached on the ${ctx.plan} plan — ${resets}, or upgrade to continue.`
    );
  }
  return { tenantId: ctx.tenantId, plan: ctx.plan };
}

export async function recordUsageEvent(input: {
  tenantId: string;
  userId: string;
  kind: UsageKind;
  quantity?: number;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  await withTenantContext(input.tenantId, async () => {
    await getDb().usageEvent.create({
      data: {
        tenantId: input.tenantId,
        userId: input.userId,
        kind: input.kind,
        quantity: input.quantity ?? 1,
        metadata: input.metadata ? (input.metadata as Prisma.InputJsonValue) : undefined,
      },
    });
  });
}

export function hashVerificationToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function generateVerificationToken(): string {
  return randomBytes(32).toString("hex");
}
