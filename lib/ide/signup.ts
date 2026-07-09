// Self-service signup — dedicated tenant per user, email verification required.

import { randomBytes } from "node:crypto";
import { getDb } from "@/lib/db/transaction-context";
import { withAuthEmailContext } from "@/lib/db/tenant-context";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import { enrollCustomer } from "@/lib/ops/customer-enrollment";
import { slugifyCustomerName, tenantIdFromSlug } from "@/lib/ops/customer-slug";
import { prisma } from "@/lib/db/client";
import { passwordStrengthError } from "@/lib/auth/password";
import {
  createEmailVerificationToken,
  markTenantIdeAccount,
  sendVerificationEmail,
} from "@/lib/auth/email-verification";
import { isDisposableEmail } from "@/lib/ide/disposable-domains";
import { normalizeIdePlan, type IdePlan } from "@/lib/ide/plans";
import { createPlanCheckoutSession } from "@/lib/stripe/checkout";
import { isStripeConfigured, requiresStripeCheckout } from "@/lib/stripe/config";
import type { BillingInterval } from "@/lib/stripe/pricing";

export interface IdeSignupInput {
  fullName: string;
  email: string;
  password: string;
  plan?: IdePlan;
  billingInterval?: BillingInterval;
}

export interface IdeSignupResult {
  tenantId: string;
  email: string;
  verificationSent: boolean;
  devVerificationLink?: string;
  checkoutUrl?: string;
  selectedPlan: IdePlan;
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

async function uniqueSlug(base: string): Promise<string> {
  const root = slugifyCustomerName(base) || "analyst";
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const suffix = randomBytes(3).toString("hex");
    const candidate = `ide_${root}_${suffix}`.slice(0, 32);
    const existing = await prisma.tenant.findUnique({
      where: { id: tenantIdFromSlug(candidate) },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  throw new Error("Could not allocate a workspace. Try again.");
}

export function ideSignupEnabled(): boolean {
  if (process.env.IDE_SIGNUP_ENABLED === "0") return false;
  return process.env.IDE_SIGNUP_ENABLED === "1" || process.env.SIGNUP_ENABLED === "1";
}

export async function signUpIdeAccount(input: IdeSignupInput): Promise<IdeSignupResult> {
  if (!isPersistenceEnabled()) {
    throw new Error("Signup requires database persistence");
  }
  if (!ideSignupEnabled()) {
    throw new Error("Signup is not enabled on this deployment");
  }

  const plan = normalizeIdePlan(input.plan);
  const provisionPlan: IdePlan =
    requiresStripeCheckout(plan) ? "free" : plan;

  const fullName = input.fullName.trim();
  const email = input.email.trim().toLowerCase();
  if (!fullName) throw new Error("Your name is required");
  if (!email) throw new Error("Email is required");
  if (isDisposableEmail(email)) {
    throw new Error("Disposable email addresses are not allowed. Use a work or personal email you control.");
  }

  const strengthError = passwordStrengthError(input.password);
  if (strengthError) throw new Error(strengthError);

  if (await isEmailTaken(email)) {
    throw new Error("An account with this email already exists. Try signing in.");
  }

  const slug = await uniqueSlug(email.split("@")[0] || fullName);
  const enrolled = await enrollCustomer({
    companyName: `${fullName.split(" ")[0] ?? "Analyst"}'s workspace`,
    slug,
    region: "East US 2",
    adminFullName: fullName,
    adminEmail: email,
    seedMode: "empty",
    adminPassword: input.password,
  });

  await markTenantIdeAccount(enrolled.tenantId, provisionPlan);

  const user = await prisma.user.findFirst({
    where: { tenantId: enrolled.tenantId, email },
    select: { id: true },
  });
  if (!user) throw new Error("Account provisioning failed");

  let checkoutUrl: string | undefined;
  if (requiresStripeCheckout(plan)) {
    const session = await createPlanCheckoutSession({
      tenantId: enrolled.tenantId,
      userId: user.id,
      email,
      name: fullName,
      targetPlan: plan,
      billingInterval: input.billingInterval,
    });
    checkoutUrl = session.url;
  }

  const token = await createEmailVerificationToken(user.id);
  const delivery = await sendVerificationEmail({
    email,
    fullName,
    token,
    userId: user.id,
    tenantId: enrolled.tenantId,
  });

  return {
    tenantId: enrolled.tenantId,
    email,
    verificationSent: delivery.delivered,
    devVerificationLink: delivery.devLink,
    checkoutUrl,
    selectedPlan: plan,
  };
}
