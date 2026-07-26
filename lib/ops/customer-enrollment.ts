import { getDb } from "@/lib/db/transaction-context";
import { withAuthEmailContext, withTenantContext } from "@/lib/db/tenant-context";
import { prisma } from "@/lib/db/client";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import {
  ensureTenant,
  replaceTenantCore,
  seedTenantUsers,
} from "@/lib/persistence/repositories/tenant";
import type { TenantBootstrapMeta } from "@/lib/tenants/registry";
import { createEmptyTenantData } from "@/lib/tenant-bootstrap";
import { createDemoTenantData } from "@/lib/tenant-demo";
import { setUserPassword } from "@/lib/auth/password-repository";
import { markTenantEnterpriseAccount } from "@/lib/auth/email-verification";
import { generateTemporaryPassword } from "@/lib/auth/temporary-password";
import type { User } from "@/lib/types";
import {
  adminUserIdFromSlug,
  slugifyCustomerName,
  tenantIdFromSlug,
} from "./customer-slug";

import {
  mergeEnterpriseBillingFeatures,
  type EnterpriseBillingFeatures,
} from "./enterprise-billing-features";
import {
  normalizeEnterpriseTier,
  type EnterpriseTier,
} from "@/lib/stripe/enterprise-pricing";
import { Prisma } from "@prisma/client";

export interface EnrollCustomerInput {
  companyName: string;
  slug: string;
  region: string;
  subscriptionId?: string;
  adminFullName: string;
  adminEmail: string;
  seedMode: "empty" | "demo";
  /** Initial password for the tenant admin. Omit to auto-generate a temporary one. */
  adminPassword?: string;
  /** Platform / Platform Scale catalog. Defaults to Platform when omitted. */
  enterpriseTier?: EnterpriseTier;
  /** Schema continuity only — billing ignores seat count (unlimited users). */
  enterpriseSeats?: number;
  /** Existing Stripe customer for Platform list + overage billing. */
  stripeCustomerId?: string;
  /** Billing interval for the Platform subscription. */
  billingInterval?: "monthly" | "annual";
  /**
   * When true (default if catalog configured), create/update Stripe subscription
   * with one Platform SKU + metered overage items (send_invoice).
   */
  createStripeSubscription?: boolean;
}

export interface EnrolledCustomerResult {
  tenantId: string;
  tenantName: string;
  adminUserId: string;
  adminEmail: string;
  seedMode: "empty" | "demo";
  loginUrl: string;
  /** Present only when a password was auto-generated — show once, then discard. */
  temporaryPassword?: string;
  enterpriseTier?: EnterpriseTier;
  enterpriseSeats?: number;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  stripeSubscriptionCreated?: boolean;
  /** Present when enroll succeeded but Stripe subscription bootstrap failed. */
  stripeBootstrapError?: string;
}

export interface CustomerSummary {
  id: string;
  name: string;
  productKind: string;
  idePlan: string | null;
  region: string | null;
  subscriptionId: string | null;
  createdAt: string;
  userCount: number;
  indicatorCount: number;
  lookupSessionCount: number;
}

export type CustomerListFilter = "all" | "enterprise" | "analyst_ide";

function bundleForTenant(tenantId: string, mode: "empty" | "demo") {
  const bundle = mode === "demo" ? createDemoTenantData() : createEmptyTenantData();
  if (!tenantId.includes("acme")) {
    return {
      ...bundle,
      sources: bundle.sources.map((s) => ({ ...s, id: `${tenantId}__${s.id}` })),
    };
  }
  return bundle;
}

async function isEmailTaken(email: string): Promise<boolean> {
  return withAuthEmailContext(email.trim(), async () => {
    const row = await getDb().user.findFirst({
      where: { email: { equals: email.trim(), mode: "insensitive" } },
      select: { id: true },
    });
    return Boolean(row);
  });
}

export async function listCustomers(
  filter: CustomerListFilter = "all"
): Promise<CustomerSummary[]> {
  const rows = await prisma.tenant.findMany({
    where:
      filter === "all"
        ? undefined
        : { productKind: filter === "enterprise" ? "enterprise" : "analyst_ide" },
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { users: true, indicators: true, lookupSessions: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    productKind: row.productKind,
    idePlan: row.idePlan,
    region: row.region,
    subscriptionId: row.subscriptionId,
    createdAt: row.createdAt.toISOString(),
    userCount: row._count.users,
    indicatorCount: row._count.indicators,
    lookupSessionCount: row._count.lookupSessions,
  }));
}

export async function enrollCustomer(
  input: EnrollCustomerInput
): Promise<EnrolledCustomerResult> {
  if (!isPersistenceEnabled()) {
    throw new Error("DATABASE_URL is required to enroll customers");
  }

  const slug = slugifyCustomerName(input.slug);
  if (!slug) throw new Error("Company slug is required");

  const tenantId = tenantIdFromSlug(slug);
  const existing = await prisma.tenant.findUnique({ where: { id: tenantId } });
  if (existing) {
    throw new Error(`Customer already exists (${tenantId})`);
  }

  const email = input.adminEmail.trim().toLowerCase();
  if (await isEmailTaken(email)) {
    throw new Error(`Email ${email} is already assigned to a user`);
  }

  const meta: TenantBootstrapMeta = {
    id: tenantId,
    name: input.companyName.trim(),
    subscriptionId:
      input.subscriptionId?.trim() || `sub-${slug}-${Date.now().toString(36)}`,
    region: input.region.trim() || "East US 2",
  };

  const adminUser: User = {
    id: adminUserIdFromSlug(slug),
    fullName: input.adminFullName.trim(),
    email,
    role: "admin",
    positionTitle: "Tenant admin",
    team: "Security",
  };

  const providedPassword = input.adminPassword?.trim();
  const temporaryPassword = providedPassword ? undefined : generateTemporaryPassword();
  const initialPassword = providedPassword || temporaryPassword!;

  await withTenantContext(tenantId, async () => {
    await ensureTenant(meta);
    await seedTenantUsers(tenantId, [adminUser]);
    await replaceTenantCore(tenantId, bundleForTenant(tenantId, input.seedMode));
  });
  await setUserPassword(tenantId, adminUser.id, initialPassword);
  await markTenantEnterpriseAccount(tenantId);

  const tier = normalizeEnterpriseTier(input.enterpriseTier);
  const seats = Math.max(1, Math.floor(input.enterpriseSeats ?? 1));
  const billing: EnterpriseBillingFeatures = {
    tier,
    seats,
    ...(input.stripeCustomerId?.trim()
      ? { stripeCustomerId: input.stripeCustomerId.trim() }
      : {}),
  };

  const existingFeatures = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { features: true },
  });
  const features = mergeEnterpriseBillingFeatures(existingFeatures?.features, billing);
  await prisma.tenant.update({
    where: { id: tenantId },
    data: {
      idePlan: tier,
      features: features as unknown as Prisma.InputJsonValue,
      ...(billing.stripeCustomerId
        ? { stripeCustomerId: billing.stripeCustomerId }
        : {}),
    },
  });

  let stripeCustomerId = billing.stripeCustomerId;
  let stripeSubscriptionId: string | undefined;
  let stripeSubscriptionCreated: boolean | undefined;

  const { isEnterpriseStripeCatalogConfigured } = await import(
    "@/lib/stripe/enterprise-pricing"
  );
  const shouldCreateSubscription =
    input.createStripeSubscription ?? isEnterpriseStripeCatalogConfigured();

  if (shouldCreateSubscription) {
    try {
      const { ensureEnterpriseSubscription } = await import(
        "@/lib/stripe/enterprise-subscription"
      );
      const subscription = await ensureEnterpriseSubscription({
        tenantId,
        companyName: meta.name,
        adminEmail: email,
        tier,
        seats,
        billingInterval: input.billingInterval ?? "annual",
        stripeCustomerId,
        collectionMethod: "send_invoice",
      });
      stripeCustomerId = subscription.stripeCustomerId;
      stripeSubscriptionId = subscription.stripeSubscriptionId;
      stripeSubscriptionCreated = subscription.created;
    } catch (error) {
      console.error("[ops] enterprise Stripe subscription bootstrap failed", error);
      // Tenant is already enrolled — surface billing failure without rolling back.
      return {
        tenantId,
        tenantName: meta.name,
        adminUserId: adminUser.id,
        adminEmail: email,
        seedMode: input.seedMode,
        loginUrl: `${(
          process.env.NEXT_PUBLIC_APP_URL?.trim() ||
          process.env.NEXTAUTH_URL?.trim() ||
          "http://localhost:3001"
        ).replace(/\/$/, "")}/login`,
        temporaryPassword,
        enterpriseTier: tier,
        enterpriseSeats: seats,
        stripeCustomerId,
        stripeBootstrapError:
          error instanceof Error ? error.message : String(error),
      };
    }
  }

  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.NEXTAUTH_URL?.trim() ||
    "http://localhost:3001";

  return {
    tenantId,
    tenantName: meta.name,
    adminUserId: adminUser.id,
    adminEmail: email,
    seedMode: input.seedMode,
    loginUrl: `${baseUrl.replace(/\/$/, "")}/login`,
    temporaryPassword,
    enterpriseTier: tier,
    enterpriseSeats: seats,
    stripeCustomerId,
    stripeSubscriptionId,
    stripeSubscriptionCreated,
  };
}
