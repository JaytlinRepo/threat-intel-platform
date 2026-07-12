/**
 * JIT-provision a Lookup (analyst_ide) tenant from Google OAuth signup.
 * Leaves emailVerifiedAt / phoneVerifiedAt null so middleware requires phone
 * unlock. Never creates enterprise tenants.
 */

import { randomBytes } from "node:crypto";
import { getDb } from "@/lib/db/transaction-context";
import { withAuthEmailContext, withTenantContext } from "@/lib/db/tenant-context";
import { markTenantIdeAccount } from "@/lib/auth/email-verification";
import { enrollCustomer } from "@/lib/ops/customer-enrollment";
import { slugifyCustomerName, tenantIdFromSlug } from "@/lib/ops/customer-slug";
import { userAcceptanceDocuments } from "@/lib/legal/catalog";
import { recordUserLegalAcceptance } from "@/lib/persistence/repositories/legal-acceptance";
import { isDisposableEmail } from "@/lib/ide/disposable-domains";
import { normalizeIdePlan, type IdePlan } from "@/lib/ide/plans";
import { ideSignupEnabled } from "@/lib/ide/signup";
import { lookupBillingPayPath } from "@/lib/lookup-product";
import { notifyLookupSignupVerified } from "@/lib/ide/lookup-ops-alerts";
import { sendLookupWelcomeEmail } from "@/lib/ide/lookup-welcome";
import { requiresStripeCheckout } from "@/lib/stripe/config";
import type { BillingInterval } from "@/lib/stripe/pricing";
import { prisma } from "@/lib/db/client";
import { isPersistenceEnabled } from "@/lib/persistence/config";

export type ProvisionGoogleLookupResult = {
  userId: string;
  tenantId: string;
  email: string;
  selectedPlan: IdePlan;
  checkoutPath?: string;
};

async function uniqueSlug(seed: string): Promise<string> {
  const base = slugifyCustomerName(seed) || "analyst";
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = attempt === 0 ? base : `${base}-${randomBytes(2).toString("hex")}`;
    const tenantId = tenantIdFromSlug(candidate);
    const existing = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  return `${base}-${randomBytes(4).toString("hex")}`;
}

async function isEmailTaken(email: string): Promise<boolean> {
  return withAuthEmailContext(email, async () => {
    const row = await getDb().user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true },
    });
    return Boolean(row);
  });
}

async function recordSignupLegalAcceptances(tenantId: string, userId: string): Promise<void> {
  for (const document of userAcceptanceDocuments()) {
    await recordUserLegalAcceptance({
      tenantId,
      userId,
      documentId: document.id,
      documentVersion: document.version,
    });
  }
}

export async function provisionGoogleLookupUser(input: {
  email: string;
  fullName: string;
  plan: IdePlan;
  billingInterval?: BillingInterval;
}): Promise<ProvisionGoogleLookupResult> {
  if (!isPersistenceEnabled()) {
    throw new Error("Google signup requires database persistence");
  }
  if (!ideSignupEnabled()) {
    throw new Error("Signup is not enabled on this deployment");
  }

  const email = input.email.trim().toLowerCase();
  if (!email || !email.includes("@")) {
    throw new Error("A verified Google email is required");
  }
  if (isDisposableEmail(email)) {
    throw new Error("Use a lasting email address — disposable domains are not supported");
  }
  if (await isEmailTaken(email)) {
    throw new Error("An account with this email already exists. Try signing in.");
  }

  const selectedPlan = normalizeIdePlan(input.plan);
  const provisionPlan: IdePlan = requiresStripeCheckout(selectedPlan) ? "free" : selectedPlan;
  const fullName = input.fullName.trim() || email.split("@")[0] || "Analyst";
  const slug = await uniqueSlug(email.split("@")[0] || fullName);

  const enrolled = await enrollCustomer({
    companyName: `${fullName.split(" ")[0] ?? "Analyst"}'s workspace`,
    slug,
    region: "East US 2",
    adminFullName: fullName,
    adminEmail: email,
    seedMode: "empty",
    adminPassword: randomBytes(32).toString("hex"),
  });

  await markTenantIdeAccount(enrolled.tenantId, provisionPlan);

  const user = await prisma.user.findFirst({
    where: { tenantId: enrolled.tenantId, email },
    select: { id: true },
  });
  if (!user) throw new Error("Google account provisioning failed");

  // SSO-only — clear the random enroll password so credentials login cannot use it.
  await withTenantContext(enrolled.tenantId, async () => {
    await getDb().user.update({
      where: { id: user.id },
      data: { passwordHash: null },
    });
  });

  // Leave emailVerifiedAt / phoneVerifiedAt null until phone OTP (1B).
  await recordSignupLegalAcceptances(enrolled.tenantId, user.id);

  const checkoutPath = requiresStripeCheckout(selectedPlan)
    ? lookupBillingPayPath(selectedPlan, input.billingInterval ?? "monthly")
    : undefined;

  await notifyLookupSignupVerified({
    email,
    fullName,
    tenantId: enrolled.tenantId,
    userId: user.id,
    verifyChannel: "email",
    selectedPlan,
    checkoutStarted: Boolean(checkoutPath),
  }).catch((err) => {
    console.error("[signup] google lookup ops alert failed", err);
  });

  await sendLookupWelcomeEmail({
    email,
    fullName,
    plan: selectedPlan,
    checkoutStarted: Boolean(checkoutPath),
    userId: user.id,
    tenantId: enrolled.tenantId,
  }).catch((err) => {
    console.error("[signup] google lookup welcome email failed", err);
  });

  return {
    userId: user.id,
    tenantId: enrolled.tenantId,
    email,
    selectedPlan,
    checkoutPath,
  };
}
