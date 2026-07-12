"use server";

import { getServerSession } from "next-auth";
import { getSessionAuth } from "@/lib/auth/resolve-tenant";
import { authOptions } from "@/lib/auth/options";
import { verifyEmailToken } from "@/lib/auth/email-verification";
import { verifyPhoneOtp, sendPhoneVerificationOtp } from "@/lib/auth/phone-verification";
import { maskPhoneNumber } from "@/lib/auth/phone";
import { enrichIndicator } from "@/lib/enrichment/orchestrator";
import {
  isServerConfiguredForKind,
  resolveServerCredentialsForKind,
} from "@/lib/server/tenant-credentials";
import { applicableEnrichmentKinds } from "@/lib/enrichment/applicable-kinds";
import { withTenantContext, withAuthLookupContext } from "@/lib/db/tenant-context";
import { tenantMetaForId } from "@/lib/persistence/config";
import { ensureTenant } from "@/lib/persistence/repositories/tenant";
import { buildDeterministicAgentBrief } from "@/lib/indicator-brief-deterministic";
import { runBriefGeneration } from "@/lib/ai/brief-service";
import type { GenerateIndicatorBriefResponse } from "@/lib/indicator-brief-generate";
import { isAzureOpenAiConfigured } from "@/lib/server/azure-openai";
import { shouldReuseCachedBrief } from "@/lib/indicator-brief-cache-policy";
import { isShareableTlp } from "./lookup-share";
import {
  createLookupShare,
  listLookupShares,
  revokeLookupShare,
} from "./lookup-share-repository";
import {
  getIdeBriefCache,
  upsertIdeBriefCache,
} from "@/lib/persistence/repositories/ide-brief-cache";
import { getCatalogEntry } from "@/lib/integration-catalog";
import type { IndicatorType } from "@/lib/types";
import { signUpIdeAccount, type IdeSignupInput } from "./signup";
import { buildIdeOpenContext } from "./open-context";
import { inferMitreTechniquesFromEnrichment } from "./mitre-infer";
import {
  assertManualRefreshAllowed,
  EnrichmentRefreshCooldownError,
} from "@/lib/enrichment/refresh-cooldown";
import {
  createLookupSession,
  deleteLookupSession,
  findLookupSessionByValue,
  getLookupSession,
  listLookupHistory,
  searchLookupHistoryByPrefix,
  updateLookupSession,
  type LookupSessionRecord,
  type LookupSessionWithVerdict,
  type LookupHistoryEntry,
} from "./lookup-repository";
import { buildLookupVerdict } from "./verdict";
import { buildLookupIntel } from "./intel";
import type { IdeBulkLookupRow } from "./bulk-lookup";
import {
  bulkLookupRowFromSession,
  BULK_LOOKUP_CONCURRENCY,
  mapWithConcurrency,
} from "./bulk-lookup";
import { resolveLookupSessionMitre } from "./lookup-mitre";
import {
  assertUsageAllowed,
  getIdeTenantContext,
  getUsageSummaryForUser,
  recordUsageEvent,
} from "./usage";
import { buildIdeBriefToolContext } from "./brief-context";
import { buildIdeLookupReport } from "./report";
import { IDE_PLAN_LIMITS } from "./plans";
import type { IdePlan } from "./plans";
import { changeIdeTenantPlan } from "./plan-upgrade-service";
import { isIdePlanUpgrade } from "./plan-upgrade";
import { createPlanCheckoutSession } from "@/lib/stripe/checkout";
import { createPlanSubscriptionPayment } from "@/lib/stripe/embedded-subscription";
import { createBillingPortalSession } from "@/lib/stripe/portal";
import { isStripeConfigured, requiresStripeCheckout } from "@/lib/stripe/config";
import type { BillingInterval } from "@/lib/stripe/pricing";
import { normalizeLocale, type SupportedLocale } from "@/lib/i18n/locales";
import type { LookupNotificationPreference } from "./lookup-notification-preferences";
import {
  applyStripeSubscriptionToTenant,
  getTenantBillingState,
} from "@/lib/stripe/sync-subscription";
import { getStripeClient } from "@/lib/stripe/client";
import { lookupBillingPayPath } from "@/lib/lookup-product";
import { countChargeableLookupInputs, parseLookupInput, shouldRunLookupEnrichment } from "./lookup-quota";
import { lookupEnrichmentNeedsRecovery } from "./lookup-enrichment";
import {
  canSuggestLookupPrefix,
  enrichmentCacheSuggestions,
  mergeLookupSuggestions,
  LOOKUP_SUGGEST_LIMIT,
  type LookupSuggestion,
} from "./lookup-suggest";
import { searchVendorEnrichmentIndicatorsByPrefix } from "@/lib/persistence/repositories/vendor-cache";
import {
  formatLookupAuthorName,
  validateLookupRemarkInput,
  type LookupRemarkListResult,
  type LookupRemarkPostResult,
} from "./community-remarks";
import {
  listLookupCommunityRemarks,
  postLookupCommunityRemark,
} from "./community-remark-repository";
import {
  changeLookupAccountPassword,
  getLookupAccountLocale,
  getLookupAccountProfile,
  getLookupNotificationPreferences,
  updateLookupAccountLocale,
  updateLookupAccountName,
  updateLookupNotificationPreferences,
} from "./account-profile";

async function requireIdeSession() {
  // Prefer a full JWT, but recover tenant/role from the DB when the cookie is
  // missing those claims — otherwise history/lookups fail while the UI looks signed in.
  const full = await getSessionAuth();
  if (full) {
    const ctx = await getIdeTenantContext(full.userId);
    if (!ctx || ctx.productKind !== "analyst_ide") {
      throw new Error("Lookup account required");
    }
    return { session: full, ctx };
  }

  const raw = await getServerSession(authOptions);
  if (!raw?.userId) throw new Error("Sign in required");
  const ctx = await getIdeTenantContext(raw.userId);
  if (!ctx || ctx.productKind !== "analyst_ide") {
    throw new Error("Lookup account required");
  }
  return {
    session: {
      userId: raw.userId,
      tenantId: raw.tenantId ?? ctx.tenantId,
      role: raw.role ?? ("user" as const),
    },
    ctx,
  };
}

async function runEnrichment(
  tenantId: string,
  type: IndicatorType,
  value: string,
  options?: { bypassCache?: boolean }
) {
  await withTenantContext(tenantId, async () => {
    await ensureTenant(tenantMetaForId(tenantId));
  });
  const kinds = applicableEnrichmentKinds(type);
  const credentialEntries = await Promise.all(
    kinds.map(async (kind) => [kind, await resolveServerCredentialsForKind(tenantId, kind, [])] as const)
  );
  const credentialMap = new Map<string, Record<string, string>>(credentialEntries);
  return enrichIndicator({
    tenantId,
    indicatorType: type,
    indicatorValue: value,
    bypassCache: options?.bypassCache,
    resolveCredentials: (kind) => credentialMap.get(kind) ?? {},
    toolPlanMode: "standard",
  });
}

export async function ideSignUpAction(input: IdeSignupInput) {
  return signUpIdeAccount(input);
}

export async function ideVerifyEmailAction(token: string) {
  const result = await verifyEmailToken(token);
  if (!result) throw new Error("Invalid or expired verification link");
  return result;
}

export async function ideVerifyPhoneAction(code: string) {
  const { session } = await requireIdeSession();
  const result = await verifyPhoneOtp(session.userId, code);
  if (!result) throw new Error("Invalid or expired verification code");

  // Google / SSO-only accounts: treating phone verify as full unlock also marks
  // email verified (Google already asserted the address).
  await withAuthLookupContext(session.userId, async () => {
    const { getDb } = await import("@/lib/db/transaction-context");
    const row = await getDb().user.findFirst({
      where: { id: session.userId },
      select: { passwordHash: true, emailVerifiedAt: true },
    });
    if (row && !row.passwordHash && !row.emailVerifiedAt) {
      await getDb().user.update({
        where: { id: session.userId },
        data: { emailVerifiedAt: new Date() },
      });
    }
  });

  return result;
}

/** Status for /lookup/verify-account — drives phone-collect vs OTP vs email UI. */
export async function ideVerificationStatusAction(): Promise<{
  hasPassword: boolean;
  hasPhone: boolean;
  maskedPhone: string | null;
  phoneVerified: boolean;
  emailVerified: boolean;
  accountVerified: boolean;
}> {
  const { session, ctx } = await requireIdeSession();
  const row = await withAuthLookupContext(session.userId, async () => {
    const { getDb } = await import("@/lib/db/transaction-context");
    return getDb().user.findFirst({
      where: { id: session.userId },
      select: {
        passwordHash: true,
        phone: true,
        phoneVerifiedAt: true,
        emailVerifiedAt: true,
      },
    });
  });
  return {
    hasPassword: Boolean(row?.passwordHash),
    hasPhone: Boolean(row?.phone),
    maskedPhone: row?.phone ? maskPhoneNumber(row.phone) : null,
    phoneVerified: Boolean(row?.phoneVerifiedAt ?? ctx.phoneVerifiedAt),
    emailVerified: Boolean(row?.emailVerifiedAt ?? ctx.emailVerifiedAt),
    accountVerified: ctx.accountVerified,
  };
}

/** OAuth Lookup signup: collect phone, then SMS OTP (required before unlock). */
export async function ideSetPhoneAndSendOtpAction(phoneRaw: string): Promise<{
  maskedPhone: string;
  devCode?: string;
}> {
  const { session, ctx } = await requireIdeSession();
  if (ctx.phoneVerifiedAt) {
    throw new Error("Phone is already verified");
  }
  const { normalizePhoneNumber } = await import("@/lib/auth/phone");
  const phone = normalizePhoneNumber(phoneRaw);

  const { withAuthPhoneContext } = await import("@/lib/db/tenant-context");
  const { getDb } = await import("@/lib/db/transaction-context");
  const taken = await withAuthPhoneContext(phone, async () => {
    const existing = await getDb().user.findFirst({
      where: { phone, NOT: { id: session.userId } },
      select: { id: true },
    });
    return Boolean(existing);
  });
  if (taken) {
    throw new Error("An account with this phone number already exists. Try signing in.");
  }

  await withAuthLookupContext(session.userId, async () => {
    await getDb().user.update({
      where: { id: session.userId },
      data: { phone, phoneVerifiedAt: null },
    });
  });

  const delivery = await sendPhoneVerificationOtp({
    userId: session.userId,
    phone,
  });
  return {
    maskedPhone: maskPhoneNumber(phone),
    devCode: delivery.devCode,
  };
}

export async function ideConsumeOauthCheckoutAction(): Promise<{ path: string | null }> {
  await requireIdeSession();
  const { consumeLookupOauthCheckoutPath } = await import(
    "@/lib/auth/lookup-oauth-signup-intent"
  );
  return { path: await consumeLookupOauthCheckoutPath() };
}

export async function ideResendVerificationAction(): Promise<{ devLink?: string }> {
  const { session, ctx } = await requireIdeSession();
  if (ctx.emailVerifiedAt) return {};
  const { createEmailVerificationToken, sendVerificationEmail } = await import(
    "@/lib/auth/email-verification"
  );
  const { getDb } = await import("@/lib/db/transaction-context");
  const { withAuthLookupContext } = await import("@/lib/db/tenant-context");
  const user = await withAuthLookupContext(session.userId, async () =>
    getDb().user.findFirst({
      where: { id: session.userId },
      select: { email: true, fullName: true },
    })
  );
  if (!user) throw new Error("Account not found");
  const token = await createEmailVerificationToken(session.userId);
  const delivery = await sendVerificationEmail({
    email: user.email,
    fullName: user.fullName,
    token,
    userId: session.userId,
    tenantId: ctx.tenantId,
  });
  return { devLink: delivery.devLink };
}

export async function ideResendPhoneVerificationAction(): Promise<{ devCode?: string; maskedPhone?: string }> {
  const { session, ctx } = await requireIdeSession();
  if (ctx.phoneVerifiedAt) return {};
  const { getDb } = await import("@/lib/db/transaction-context");
  const { withAuthLookupContext } = await import("@/lib/db/tenant-context");
  const user = await withAuthLookupContext(session.userId, async () =>
    getDb().user.findFirst({
      where: { id: session.userId },
      select: { phone: true },
    })
  );
  if (!user?.phone) throw new Error("No phone number on this account");
  const delivery = await sendPhoneVerificationOtp({
    userId: session.userId,
    phone: user.phone,
  });
  return {
    devCode: delivery.devCode,
    maskedPhone: maskPhoneNumber(user.phone),
  };
}

export async function ideUsageSummaryAction() {
  const { session } = await requireIdeSession();
  return getUsageSummaryForUser(session.userId);
}

export async function ideChangePlanAction(targetPlan: IdePlan) {
  const { session, ctx } = await requireIdeSession();
  if (!ctx.accountVerified) {
    throw new Error("Verify your email or phone before changing your plan");
  }
  return changeIdeTenantPlan({
    tenantId: ctx.tenantId,
    userId: session.userId,
    currentPlan: ctx.plan,
    targetPlan,
  });
}

export async function ideBillingContextAction() {
  const { ctx } = await requireIdeSession();
  const billing = await getTenantBillingState(ctx.tenantId);
  return {
    stripeEnabled: isStripeConfigured(),
    stripeCustomerId: billing?.stripeCustomerId ?? null,
    stripeSubscriptionId: billing?.stripeSubscriptionId ?? null,
    billingStatus: billing?.billingStatus ?? null,
    billingPeriodEnd: billing?.billingPeriodEnd?.toISOString() ?? null,
  };
}

export async function ideStartCheckoutAction(
  targetPlan: IdePlan,
  billingInterval?: BillingInterval
): Promise<{ path: string }> {
  const { session, ctx } = await requireIdeSession();
  if (!ctx.accountVerified) {
    throw new Error("Verify your email or phone before upgrading");
  }
  if (!requiresStripeCheckout(targetPlan)) {
    throw new Error("Checkout is only required for paid plans");
  }
  if (!isIdePlanUpgrade(ctx.plan, targetPlan)) {
    throw new Error("Checkout is only available for plan upgrades");
  }

  // Validate session exists; payment is collected on-site.
  void session.userId;
  return { path: lookupBillingPayPath(targetPlan, billingInterval) };
}

/** Create an incomplete Stripe subscription and return Payment Element secrets. */
export async function ideStartEmbeddedCheckoutAction(
  targetPlan: IdePlan,
  billingInterval?: BillingInterval
): Promise<{
  clientSecret: string;
  subscriptionId: string;
  publishableKey: string;
}> {
  const { session, ctx } = await requireIdeSession();
  if (!ctx.accountVerified) {
    throw new Error("Verify your email or phone before upgrading");
  }
  if (!requiresStripeCheckout(targetPlan)) {
    throw new Error("Checkout is only required for paid plans");
  }
  if (!isIdePlanUpgrade(ctx.plan, targetPlan)) {
    throw new Error("Checkout is only available for plan upgrades");
  }

  const { getDb } = await import("@/lib/db/transaction-context");
  const { withAuthLookupContext } = await import("@/lib/db/tenant-context");
  const user = await withAuthLookupContext(session.userId, async () =>
    getDb().user.findFirst({
      where: { id: session.userId },
      select: { email: true, fullName: true },
    })
  );
  if (!user) throw new Error("Account not found");

  return createPlanSubscriptionPayment({
    tenantId: ctx.tenantId,
    userId: session.userId,
    email: user.email,
    name: user.fullName,
    targetPlan,
    billingInterval,
  });
}

/** After Payment Element succeeds, sync the subscription into the tenant (webhook may lag). */
export async function ideConfirmSubscriptionPaymentAction(
  subscriptionId: string
): Promise<{ plan: IdePlan; billingStatus: string | null }> {
  const { session, ctx } = await requireIdeSession();
  const stripe = getStripeClient();
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  const tenantId = subscription.metadata?.tenantId?.trim();
  if (!tenantId || tenantId !== ctx.tenantId) {
    throw new Error("Subscription does not belong to this workspace");
  }
  if (subscription.status !== "active" && subscription.status !== "trialing") {
    throw new Error(
      `Subscription is not active yet (${subscription.status}). Wait a moment and try again.`
    );
  }
  const customerId =
    typeof subscription.customer === "string"
      ? subscription.customer
      : subscription.customer?.id;
  if (!customerId) {
    throw new Error("Subscription is missing a Stripe customer");
  }

  const result = await applyStripeSubscriptionToTenant({
    tenantId,
    userId: session.userId,
    subscription,
    customerId,
    source: "stripe_embedded_confirm",
  });
  return { plan: result.plan, billingStatus: result.billingStatus };
}

/** @deprecated Prefer on-site Payment Element via ideStartEmbeddedCheckoutAction. */
export async function ideStartHostedCheckoutAction(
  targetPlan: IdePlan,
  billingInterval?: BillingInterval
): Promise<{ url: string }> {
  const { session, ctx } = await requireIdeSession();
  if (!ctx.accountVerified) {
    throw new Error("Verify your email or phone before upgrading");
  }
  if (!requiresStripeCheckout(targetPlan)) {
    throw new Error("Checkout is only required for paid plans");
  }
  if (!isIdePlanUpgrade(ctx.plan, targetPlan)) {
    throw new Error("Checkout is only available for plan upgrades");
  }

  const { getDb } = await import("@/lib/db/transaction-context");
  const { withAuthLookupContext } = await import("@/lib/db/tenant-context");
  const user = await withAuthLookupContext(session.userId, async () =>
    getDb().user.findFirst({
      where: { id: session.userId },
      select: { email: true, fullName: true },
    })
  );
  if (!user) throw new Error("Account not found");

  return createPlanCheckoutSession({
    tenantId: ctx.tenantId,
    userId: session.userId,
    email: user.email,
    name: user.fullName,
    targetPlan,
    billingInterval,
  });
}

export async function ideBillingPortalAction(): Promise<{ url: string }> {
  const { ctx } = await requireIdeSession();
  const billing = await getTenantBillingState(ctx.tenantId);
  if (!billing?.stripeCustomerId) {
    throw new Error("No billing account found for this workspace");
  }
  return createBillingPortalSession({ stripeCustomerId: billing.stripeCustomerId });
}

/** @deprecated Use ideChangePlanAction */
export const ideUpgradePlanAction = ideChangePlanAction;

export async function ideHistoryAction(): Promise<LookupHistoryEntry[]> {
  const { session, ctx } = await requireIdeSession();
  return listLookupHistory({
    tenantId: ctx.tenantId,
    userId: session.userId,
  });
}

export async function ideRemoveHistoryAction(sessionId: string): Promise<void> {
  const { session, ctx } = await requireIdeSession();
  const removed = await deleteLookupSession({
    tenantId: ctx.tenantId,
    userId: session.userId,
    sessionId,
  });
  if (!removed) throw new Error("Lookup session not found");
}

/** Typeahead over user history and the shared vendor enrichment cache — no billing. */
export async function ideSuggestLookupAction(input: {
  prefix: string;
}): Promise<LookupSuggestion[]> {
  const { session, ctx } = await requireIdeSession();
  const prefix = input.prefix.trim();
  if (!canSuggestLookupPrefix(prefix)) return [];

  const [historyRows, cacheRows] = await Promise.all([
    searchLookupHistoryByPrefix({
      tenantId: ctx.tenantId,
      userId: session.userId,
      prefix,
      limit: 6,
    }),
    searchVendorEnrichmentIndicatorsByPrefix({ prefix, limit: 6 }),
  ]);

  return mergeLookupSuggestions({
    history: historyRows.map((row) => ({
      value: row.normalizedValue,
      indicatorType: row.indicatorType,
    })),
    enrichmentCache: enrichmentCacheSuggestions(cacheRows, 6),
    limit: LOOKUP_SUGGEST_LIMIT,
  });
}

/** Attach the derived (non-persisted) verdict, traits, and intel profile to a record. */
function withDerivedView(record: LookupSessionRecord): LookupSessionWithVerdict {
  const mitre = resolveLookupSessionMitre(record);
  const normalized: LookupSessionRecord = {
    ...record,
    mitreTechniqueIds: mitre.mitreTechniqueIds,
    inferredActivityClass: mitre.inferredActivityClass,
  };
  const bundle = buildLookupVerdict(normalized);
  const intel = buildLookupIntel(normalized);
  return {
    ...normalized,
    verdict: bundle?.verdict ?? null,
    verdictEvidence: bundle?.evidence ?? [],
    verdictSources: bundle?.sources ?? [],
    verdictChip: bundle?.chip ?? null,
    traits: intel.traits,
    tags: intel.tags,
    intelProfile: intel.intelProfile,
  };
}

export async function ideLookupAction(input: {
  value: string;
  indicatorType?: IndicatorType;
  sessionId?: string;
  /** When true, re-query vendors without billing a lookup quota. */
  refresh?: boolean;
}): Promise<LookupSessionWithVerdict> {
  const { session, ctx } = await requireIdeSession();
  const { tenantId } = ctx;
  const { type, value } = parseLookupInput(input.value, input.indicatorType);

  let existing: LookupSessionRecord | null = null;
  if (input.sessionId) {
    existing = await getLookupSession(tenantId, session.userId, input.sessionId);
    if (!existing) throw new Error("Lookup session not found");
  } else {
    existing = await findLookupSessionByValue(tenantId, session.userId, value);
  }

  const needsRecovery = existing
    ? await lookupEnrichmentNeedsRecovery(existing.enrichment, type, tenantId)
    : false;
  const shouldEnrich = shouldRunLookupEnrichment({
    hasExistingSession: Boolean(existing),
    refresh: Boolean(input.refresh),
    needsRecovery,
  });
  if (!shouldEnrich && existing) {
    const record = await updateLookupSession({
      tenantId,
      sessionId: existing.id,
      userId: session.userId,
    });
    return withDerivedView(record);
  }

  const isCredentialRecovery = Boolean(existing && needsRecovery && !input.refresh);
  const isManualRefresh = Boolean(existing && input.refresh);
  if (isManualRefresh) {
    assertManualRefreshAllowed(existing!.lastManualEnrichmentAt);
    await assertUsageAllowed(session.userId, "manual_refresh");
  }
  if (!isCredentialRecovery && !isManualRefresh) {
    await assertUsageAllowed(session.userId, "lookup");
  }

  const enrichment = await runEnrichment(tenantId, type, value, {
    bypassCache: Boolean(input.refresh) || needsRecovery,
  });
  const { activityClass, techniqueIds } = inferMitreTechniquesFromEnrichment(enrichment);
  const manualRefreshAt = isManualRefresh ? new Date() : undefined;

  let record: LookupSessionRecord;
  if (existing) {
    record = await updateLookupSession({
      tenantId,
      sessionId: existing.id,
      userId: session.userId,
      enrichment,
      brief: null,
      mitreTechniqueIds: techniqueIds,
      inferredActivityClass: activityClass,
      lastManualEnrichmentAt: manualRefreshAt,
    });
  } else {
    record = await createLookupSession({
      tenantId,
      userId: session.userId,
      indicatorType: type,
      value: input.value.trim(),
      normalizedValue: value,
      enrichment,
      mitreTechniqueIds: techniqueIds,
      inferredActivityClass: activityClass,
    });
  }

  if (isManualRefresh) {
    await recordUsageEvent({
      tenantId,
      userId: session.userId,
      kind: "manual_refresh",
      metadata: { sessionId: record.id, value },
    });
  } else if (!isCredentialRecovery) {
    await recordUsageEvent({
      tenantId,
      userId: session.userId,
      kind: "lookup",
      metadata: { sessionId: record.id, value, refresh: false },
    });
  }

  return withDerivedView(record);
}

export async function ideRefreshEnrichmentAction(
  sessionId: string
): Promise<LookupSessionWithVerdict> {
  const { session, ctx } = await requireIdeSession();
  const existing = await getLookupSession(ctx.tenantId, session.userId, sessionId);
  if (!existing) throw new Error("Lookup session not found");

  assertManualRefreshAllowed(existing.lastManualEnrichmentAt);
  await assertUsageAllowed(session.userId, "manual_refresh");

  const enrichment = await runEnrichment(
    ctx.tenantId,
    existing.indicatorType,
    existing.normalizedValue,
    { bypassCache: true }
  );
  const { activityClass, techniqueIds } = inferMitreTechniquesFromEnrichment(enrichment);
  const record = await updateLookupSession({
    tenantId: ctx.tenantId,
    sessionId,
    userId: session.userId,
    enrichment,
    brief: null,
    mitreTechniqueIds: techniqueIds,
    inferredActivityClass: activityClass,
    lastManualEnrichmentAt: new Date(),
  });
  await recordUsageEvent({
    tenantId: ctx.tenantId,
    userId: session.userId,
    kind: "manual_refresh",
    metadata: { sessionId },
  });
  return withDerivedView(record);
}

export { EnrichmentRefreshCooldownError };

export async function ideGetSessionAction(
  sessionId: string
): Promise<LookupSessionWithVerdict | null> {
  const { session, ctx } = await requireIdeSession();
  const existing = await getLookupSession(ctx.tenantId, session.userId, sessionId);
  if (!existing) return null;

  const needsRecovery = await lookupEnrichmentNeedsRecovery(
    existing.enrichment,
    existing.indicatorType,
    ctx.tenantId
  );

  if (needsRecovery) {
    const enrichment = await runEnrichment(
      ctx.tenantId,
      existing.indicatorType,
      existing.normalizedValue,
      { bypassCache: true }
    );
    const { activityClass, techniqueIds } = inferMitreTechniquesFromEnrichment(enrichment);
    const record = await updateLookupSession({
      tenantId: ctx.tenantId,
      sessionId,
      userId: session.userId,
      enrichment,
      brief: null,
      mitreTechniqueIds: techniqueIds,
      inferredActivityClass: activityClass,
    });
    return withDerivedView(record);
  }

  const record = await updateLookupSession({
    tenantId: ctx.tenantId,
    sessionId,
    userId: session.userId,
  });
  return withDerivedView(record);
}

export async function ideSaveNotesAction(sessionId: string, notes: string): Promise<void> {
  const { session, ctx } = await requireIdeSession();
  await updateLookupSession({
    tenantId: ctx.tenantId,
    sessionId,
    userId: session.userId,
    notes,
  });
}

export async function ideListCommunityRemarksAction(input: {
  indicatorType: IndicatorType;
  normalizedValue: string;
}): Promise<LookupRemarkListResult> {
  await requireIdeSession();
  try {
    const remarks = await listLookupCommunityRemarks({
      indicatorType: input.indicatorType,
      normalizedValue: input.normalizedValue,
    });
    return { remarks, unavailable: false };
  } catch (error) {
    console.error("[ide] failed to list community remarks:", error);
    return { remarks: [], unavailable: true };
  }
}

export async function idePostCommunityRemarkAction(input: {
  sessionId: string;
  remarkKind: string;
  body: string;
  observedAt?: string | null;
}): Promise<LookupRemarkPostResult> {
  const { session, ctx } = await requireIdeSession();

  const validated = validateLookupRemarkInput({
    remarkKind: input.remarkKind,
    body: input.body,
    observedAt: input.observedAt,
  });
  if (!validated.ok) return { ok: false, error: validated.error };

  try {
    const record = await getLookupSession(ctx.tenantId, session.userId, input.sessionId);
    if (!record) return { ok: false, error: "This lookup is no longer available." };

    const { getDb } = await import("@/lib/db/transaction-context");
    const profile = await withAuthLookupContext(session.userId, async () =>
      getDb().user.findFirst({
        where: { id: session.userId },
        select: { fullName: true },
      })
    );
    const authorName = formatLookupAuthorName(profile?.fullName ?? "");

    const result = await postLookupCommunityRemark({
      indicatorType: record.indicatorType,
      normalizedValue: record.normalizedValue,
      userId: session.userId,
      authorName,
      remarkKind: validated.remarkKind,
      body: validated.body,
      observedAt: validated.observedAt,
    });
    if (!result.ok) return result;
    return { ok: true, remark: result.record, deduped: result.deduped };
  } catch (error) {
    console.error("[ide] failed to post community remark:", error);
    return { ok: false, error: "Couldn't save your remark. Please try again." };
  }
}

/**
 * Idempotent brief resolution for a lookup, run automatically when a session
 * opens. Cache-first: reuses the per-session brief, then the shared cross-tenant
 * IDE brief cache (public vendor synthesis), then calls Azure for a fresh
 * synthesis when configured.
 */
export async function ideEnsureBriefAction(
  sessionId: string
): Promise<GenerateIndicatorBriefResponse> {
  const { session, ctx } = await requireIdeSession();
  const tenantId = ctx.tenantId;
  const record = await getLookupSession(tenantId, session.userId, sessionId);
  if (!record?.enrichment) throw new Error("Lookup session not found");

  if (
    record.brief &&
    shouldReuseCachedBrief(record.brief.source, record.brief.stepsSource, isAzureOpenAiConfigured())
  ) {
    return record.brief;
  }

  const cached = await getIdeBriefCache(record.indicatorType, record.normalizedValue);
  if (
    cached &&
    shouldReuseCachedBrief(cached.source, cached.stepsSource, isAzureOpenAiConfigured())
  ) {
    await updateLookupSession({ tenantId, sessionId, userId: session.userId, brief: cached });
    return cached;
  }

  // Reuse the same profile builder the UI uses (with VT/AbuseIPDB contexts), so
  // the brief is synthesized from identical facts rather than a thinner profile.
  const { intelProfile } = buildLookupIntel(record);
  if (!intelProfile) throw new Error("Lookup session not found");

  const deterministic: GenerateIndicatorBriefResponse = {
    brief: buildDeterministicAgentBrief(intelProfile),
    suggestedSteps: [],
    thinkingTrace: "",
    source: "deterministic",
    stepsSource: "deterministic",
    configured: false,
  };

  // Briefs are an automatic part of a lookup (already metered), so they aren't
  // separately gated or charged. Upgrade to the LLM synthesis when Azure is
  // configured; the successful result is stored on the session and shared cache.
  if (isAzureOpenAiConfigured()) {
    const toolContext = buildIdeBriefToolContext({
      sessionId,
      indicatorType: record.indicatorType,
      indicatorValue: record.normalizedValue,
      activityClass: record.inferredActivityClass ?? "unknown",
      intelProfile,
    });
    const generated = await runBriefGeneration(toolContext, []).catch(
      (error: unknown) => {
        console.error("[ide] brief synthesis failed, using deterministic fallback:", error);
        return null;
      }
    );
    if (generated) {
      // Persist every synthesis result (azure or deterministic) so revisiting the
      // lookup loads the brief without re-running the client hook race.
      await updateLookupSession({ tenantId, sessionId, userId: session.userId, brief: generated });
      if (generated.source === "azure") {
        await upsertIdeBriefCache({
          indicatorType: record.indicatorType,
          indicatorValue: record.normalizedValue,
          result: generated,
          lastFetchedByTenantId: tenantId,
        });
      }
      return generated;
    }
  }

  await updateLookupSession({ tenantId, sessionId, userId: session.userId, brief: deterministic });
  return deterministic;
}

/** Build the report for a session (no metering) — shared by report + share. */
async function buildReportForSession(
  tenantId: string,
  userId: string,
  sessionId: string,
  reportSensitivity?: import("@/lib/types").Sensitivity
) {
  const record = await getLookupSession(tenantId, userId, sessionId);
  if (!record?.enrichment) throw new Error("Lookup session not found");

  const openContext = buildIdeOpenContext({
    indicatorType: record.indicatorType,
    indicatorValue: record.normalizedValue,
    enrichment: record.enrichment,
    activityClass: record.inferredActivityClass ?? "unknown",
  });

  let brief = record.brief;
  if (!brief) {
    brief = await ideEnsureBriefAction(sessionId).catch((error: unknown) => {
      console.error("[ide] brief unavailable for report, continuing without it:", error);
      return null;
    });
  }

  const verdictBundle = buildLookupVerdict(record);
  const report = buildIdeLookupReport({
    indicatorType: record.indicatorType,
    indicatorValue: record.normalizedValue,
    activityClass: record.inferredActivityClass ?? "unknown",
    mitreTechniqueIds: record.mitreTechniqueIds,
    openContext,
    enrichment: record.enrichment,
    reportSensitivity,
    brief,
    verdictChip: verdictBundle?.chip ?? undefined,
  });
  return { record, report };
}

export async function ideGenerateReportAction(
  sessionId: string,
  reportSensitivity?: import("@/lib/types").Sensitivity
) {
  const { session } = await requireIdeSession();
  const { tenantId } = await assertUsageAllowed(session.userId, "report");
  const { report } = await buildReportForSession(
    tenantId,
    session.userId,
    sessionId,
    reportSensitivity
  );
  await recordUsageEvent({ tenantId, userId: session.userId, kind: "report", metadata: { sessionId } });
  return report;
}

/** Create a public read-only share link for a lookup report. */
export async function ideCreateShareLinkAction(
  sessionId: string,
  reportSensitivity?: import("@/lib/types").Sensitivity
) {
  const { session } = await requireIdeSession();
  const { tenantId } = await assertUsageAllowed(session.userId, "report");
  const { record, report } = await buildReportForSession(
    tenantId,
    session.userId,
    sessionId,
    reportSensitivity
  );

  if (!isShareableTlp(report.reportSensitivity)) {
    throw new Error(
      "TLP:RED reports can't be shared to a public link. Lower the marking to share."
    );
  }

  const summary = await createLookupShare({
    tenantId,
    userId: session.userId,
    sessionId,
    snapshot: {
      indicatorType: record.indicatorType,
      indicatorValue: record.normalizedValue,
      tlp: report.reportSensitivity,
      report,
    },
  });
  await recordUsageEvent({
    tenantId,
    userId: session.userId,
    kind: "report",
    metadata: { sessionId, shared: true },
  });
  return summary;
}

export async function ideRevokeShareLinkAction(token: string): Promise<{ revoked: boolean }> {
  const { session, ctx } = await requireIdeSession();
  const revoked = await revokeLookupShare(ctx.tenantId, session.userId, token);
  return { revoked };
}

export async function ideListShareLinksAction() {
  const { session, ctx } = await requireIdeSession();
  return listLookupShares(ctx.tenantId, session.userId);
}

export async function ideCompareAction(input: { left: string; right: string }) {
  const { session, ctx } = await requireIdeSession();
  if (!IDE_PLAN_LIMITS[ctx.plan].compare) {
    throw new Error("Compare is not available on your plan");
  }
  const leftParsed = parseLookupInput(input.left);
  const rightParsed = parseLookupInput(input.right);
  await assertUsageAllowed(session.userId, "lookup", 2);

  const [leftEnrichment, rightEnrichment] = await Promise.all([
    runEnrichment(ctx.tenantId, leftParsed.type, leftParsed.value),
    runEnrichment(ctx.tenantId, rightParsed.type, rightParsed.value),
  ]);

  await recordUsageEvent({
    tenantId: ctx.tenantId,
    userId: session.userId,
    kind: "lookup",
    quantity: 2,
    metadata: { compare: true },
  });

  const leftMitre = inferMitreTechniquesFromEnrichment(leftEnrichment);
  const rightMitre = inferMitreTechniquesFromEnrichment(rightEnrichment);

  return {
    left: {
      ...leftParsed,
      enrichment: leftEnrichment,
      openContext: buildIdeOpenContext({
        indicatorType: leftParsed.type,
        indicatorValue: leftParsed.value,
        enrichment: leftEnrichment,
        activityClass: leftMitre.activityClass,
      }),
      mitreTechniqueIds: leftMitre.techniqueIds,
      activityClass: leftMitre.activityClass,
    },
    right: {
      ...rightParsed,
      enrichment: rightEnrichment,
      openContext: buildIdeOpenContext({
        indicatorType: rightParsed.type,
        indicatorValue: rightParsed.value,
        enrichment: rightEnrichment,
        activityClass: rightMitre.activityClass,
      }),
      mitreTechniqueIds: rightMitre.techniqueIds,
      activityClass: rightMitre.activityClass,
    },
  };
}

async function countChargeableLookups(
  tenantId: string,
  userId: string,
  rawValues: string[]
): Promise<number> {
  const seen = new Set<string>();
  const uniqueValues: string[] = [];
  for (const raw of rawValues) {
    const { value } = parseLookupInput(raw);
    if (seen.has(value)) continue;
    seen.add(value);
    uniqueValues.push(value);
  }

  const sessions = await Promise.all(
    uniqueValues.map((value) => findLookupSessionByValue(tenantId, userId, value))
  );
  const existingNormalized = new Set<string>();
  for (const session of sessions) {
    if (session) existingNormalized.add(session.normalizedValue);
  }
  return countChargeableLookupInputs(rawValues, existingNormalized);
}

async function assertBulkLookupQuota(
  tenantId: string,
  userId: string,
  rawValues: string[]
): Promise<void> {
  const chargeable = await countChargeableLookups(tenantId, userId, rawValues);
  if (chargeable > 0) {
    await assertUsageAllowed(userId, "lookup", chargeable);
  }
}

export async function idePrepareBulkLookupAction(lines: string[]): Promise<void> {
  const { session, ctx } = await requireIdeSession();
  if (!IDE_PLAN_LIMITS[ctx.plan].bulkLookup) {
    throw new Error("Bulk lookup requires Pro or Max plan");
  }

  const values = lines.map((line) => line.trim()).filter(Boolean);
  if (values.length === 0) throw new Error("Paste at least one indicator");
  if (values.length > 50) throw new Error("Maximum 50 indicators per bulk run");

  await assertBulkLookupQuota(ctx.tenantId, session.userId, values);
}

export async function ideBulkLookupAction(lines: string[]): Promise<{
  results: IdeBulkLookupRow[];
}> {
  const { session, ctx } = await requireIdeSession();
  if (!IDE_PLAN_LIMITS[ctx.plan].bulkLookup) {
    throw new Error("Bulk lookup requires Pro or Max plan");
  }

  const values = lines
    .map((line, index) => ({ line: index + 1, raw: line.trim() }))
    .filter((row) => row.raw.length > 0);

  if (values.length === 0) throw new Error("Paste at least one indicator");
  if (values.length > 50) throw new Error("Maximum 50 indicators per bulk run");

  await assertBulkLookupQuota(ctx.tenantId, session.userId, values.map((row) => row.raw));

  const results = await mapWithConcurrency(values, BULK_LOOKUP_CONCURRENCY, async (row) => {
    try {
      const record = await ideLookupAction({ value: row.raw });
      return bulkLookupRowFromSession(row.line, row.raw, record);
    } catch (error) {
      return {
        line: row.line,
        value: row.raw,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  });

  return { results };
}

export async function ideConfiguredVendorsAction(): Promise<
  Array<{ kind: string; displayName: string; configured: boolean }>
> {
  const { ctx } = await requireIdeSession();
  const kinds = ["ip", "domain", "url", "hash_sha256"] as IndicatorType[];
  const allKinds = new Set(kinds.flatMap((t) => applicableEnrichmentKinds(t)));
  const rows = await Promise.all(
    [...allKinds].map(async (kind) => {
      const entry = getCatalogEntry(kind);
      return {
        kind,
        displayName: entry?.displayName ?? kind,
        configured: await isServerConfiguredForKind(ctx.tenantId, kind),
      };
    })
  );
  return rows;
}

export async function ideGetAccountProfileAction() {
  const { session } = await requireIdeSession();
  const profile = await getLookupAccountProfile(session.userId);
  if (!profile) throw new Error("Account not found");
  return profile;
}

export async function ideUpdateAccountProfileAction(fullName: string) {
  const { session, ctx } = await requireIdeSession();
  await updateLookupAccountName(ctx.tenantId, session.userId, fullName);
  return { fullName: fullName.trim() };
}

export async function ideChangePasswordAction(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}) {
  const { session, ctx } = await requireIdeSession();
  await changeLookupAccountPassword({
    tenantId: ctx.tenantId,
    userId: session.userId,
    currentPassword: input.currentPassword,
    newPassword: input.newPassword,
    confirmPassword: input.confirmPassword,
  });
}

export async function ideGetAccountLocaleAction(): Promise<SupportedLocale | null> {
  const { session } = await requireIdeSession();
  return getLookupAccountLocale(session.userId);
}

export async function ideUpdateAccountLocaleAction(locale: string): Promise<{ locale: SupportedLocale }> {
  const { session, ctx } = await requireIdeSession();
  const normalized = normalizeLocale(locale);
  await updateLookupAccountLocale(ctx.tenantId, session.userId, normalized);
  return { locale: normalized };
}

export async function ideGetNotificationPreferencesAction(): Promise<LookupNotificationPreference[]> {
  const { session } = await requireIdeSession();
  return getLookupNotificationPreferences(session.userId);
}

export async function ideUpdateNotificationPreferencesAction(
  prefs: LookupNotificationPreference[]
): Promise<void> {
  const { session, ctx } = await requireIdeSession();
  await updateLookupNotificationPreferences(ctx.tenantId, session.userId, prefs);
}

export async function ideBeginAgentMessageAction(): Promise<void> {
  const { session } = await requireIdeSession();
  // Charge one shared Usage unit for this agent turn before any LLM work.
  const { tenantId } = await assertUsageAllowed(session.userId, "agent_message", 1);
  await recordUsageEvent({
    tenantId,
    userId: session.userId,
    kind: "agent_message",
    quantity: 1,
    metadata: { phase: "begin" },
  });
}

/** @deprecated Use ideBeginAgentMessageAction — kept for older callers. */
export const ideRecordAgentMessageAction = ideBeginAgentMessageAction;
