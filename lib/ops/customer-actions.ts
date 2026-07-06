"use server";

import { requirePlatformOperator } from "@/lib/auth/platform-operator-access";
import { isCustomerEnrollmentUiEnabled } from "@/lib/ops/console-enabled";
import {
  enrollCustomer,
  listCustomers,
  type CustomerListFilter,
  type EnrollCustomerInput,
  type EnrolledCustomerResult,
  type CustomerSummary,
} from "@/lib/ops/customer-enrollment";
import { slugifyCustomerName, tenantIdFromSlug } from "@/lib/ops/customer-slug";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import { prisma } from "@/lib/db/client";

function assertEnrollmentUi(): void {
  if (!isCustomerEnrollmentUiEnabled()) {
    throw new Error("Customer enrollment is not enabled on this deployment");
  }
}

export async function listCustomersAction(input: {
  userId: string;
  filter?: CustomerListFilter;
}): Promise<CustomerSummary[]> {
  assertEnrollmentUi();
  await requirePlatformOperator(input.userId);
  if (!isPersistenceEnabled()) return [];
  return listCustomers(input.filter ?? "all");
}

export async function enrollCustomerAction(
  input: EnrollCustomerInput & { userId: string }
): Promise<EnrolledCustomerResult> {
  assertEnrollmentUi();
  await requirePlatformOperator(input.userId);
  const { userId: _actor, ...payload } = input;
  return enrollCustomer(payload);
}

export async function previewCustomerSlugAction(input: {
  userId: string;
  companyName: string;
}): Promise<{ slug: string; tenantId: string; available: boolean }> {
  assertEnrollmentUi();
  await requirePlatformOperator(input.userId);
  const slug = slugifyCustomerName(input.companyName);
  const tenantId = tenantIdFromSlug(slug);
  if (!slug) {
    return { slug: "", tenantId: "", available: false };
  }
  if (!isPersistenceEnabled()) {
    return { slug, tenantId, available: true };
  }
  const existing = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { id: true },
  });
  return { slug, tenantId, available: !existing };
}

export async function isCustomerEnrollmentAvailableAction(input: {
  userId: string;
}): Promise<{ persistence: boolean; dedicatedMode: boolean; enrollmentEnabled: boolean }> {
  assertEnrollmentUi();
  await requirePlatformOperator(input.userId);
  const dedicatedMode = process.env.TENANT_ISOLATION_MODE === "dedicated";
  return {
    persistence: isPersistenceEnabled(),
    dedicatedMode,
    enrollmentEnabled: isCustomerEnrollmentUiEnabled(),
  };
}
