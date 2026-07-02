// Self-service signup: create a new user with their own dedicated tenant.
// Reuses the enrollment path so the tenant is shaped exactly like an
// admin-provisioned one. Guarded by signupEnabled() at the action layer.

import { randomBytes } from "node:crypto";
import { getDb } from "@/lib/db/transaction-context";
import { withAuthEmailContext } from "@/lib/db/tenant-context";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import { enrollCustomer } from "@/lib/ops/customer-enrollment";
import { slugifyCustomerName, tenantIdFromSlug } from "@/lib/ops/customer-slug";
import { prisma } from "@/lib/db/client";
import { passwordStrengthError } from "./password";

export interface SignupInput {
  fullName: string;
  email: string;
  companyName?: string;
  password: string;
}

export interface SignupResult {
  tenantId: string;
  email: string;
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
  const root = slugifyCustomerName(base) || "workspace";
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const suffix = randomBytes(3).toString("hex");
    const candidate = `${root}_${suffix}`.slice(0, 32);
    const existing = await prisma.tenant.findUnique({
      where: { id: tenantIdFromSlug(candidate) },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  throw new Error("Could not allocate a unique workspace. Try again.");
}

export async function signUp(input: SignupInput): Promise<SignupResult> {
  if (!isPersistenceEnabled()) {
    throw new Error("Signup is unavailable on this deployment");
  }

  const fullName = input.fullName.trim();
  const email = input.email.trim().toLowerCase();
  if (!fullName) throw new Error("Your name is required");
  if (!email) throw new Error("Email is required");

  const strengthError = passwordStrengthError(input.password);
  if (strengthError) throw new Error(strengthError);

  if (await isEmailTaken(email)) {
    throw new Error("An account with this email already exists. Try signing in.");
  }

  const companyName =
    input.companyName?.trim() || `${fullName.split(" ")[0]}'s workspace`;
  const slug = await uniqueSlug(input.companyName?.trim() || email.split("@")[0] || fullName);

  const enrolled = await enrollCustomer({
    companyName,
    slug,
    region: "East US 2",
    adminFullName: fullName,
    adminEmail: email,
    seedMode: "empty",
    adminPassword: input.password,
  });

  return { tenantId: enrolled.tenantId, email: enrolled.adminEmail };
}
