"use server";

import { getServerSession } from "next-auth";
import { getSessionAuth } from "@/lib/auth/resolve-tenant";
import { authOptions } from "@/lib/auth/options";
import { verifyEmailToken } from "@/lib/auth/email-verification";
import { verifyPhoneOtp } from "@/lib/auth/phone-verification";
import { maskPhoneNumber } from "@/lib/auth/phone";
import {
  sendEmailWithPhoneBackup,
  sendPhoneOtpWithEmailBackup,
} from "@/lib/auth/send-verification-with-backup";
import { applicableEnrichmentKinds } from "@/lib/enrichment/applicable-kinds";
import {
  collectRelatedIndicators,
  type RelatedIndicator,
} from "@/lib/enrichment/related-indicators";
import {
  isServerConfiguredForKind,
  resolveServerCredentialsForKind,
} from "@/lib/server/tenant-credentials";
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
  findActiveShareForSession,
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
  updateLookupSession,
  type LookupSessionRecord,
  type LookupSessionWithVerdict,
} from "./lookup-repository";
import { buildLookupIntel } from "./intel";
import { buildCveDossier, loadLinkedIndicatorsFromDb, type CveDossier } from "./cve-dossier";
import { generateCveAssessment, type CveAssessment } from "./cve-assessment";
import { buildMalwareDossier, type MalwareDossier } from "./malware-dossier";
import { generateMalwareAssessment } from "./malware-assessment";
import {
  deleteCveLookupSession,
  getCveLookupSession,
  getCveLookupSessionById,
  listCveLookupHistory,
  upsertCveLookupSession,
  type CveLookupSessionRecord,
} from "./cve-lookup-repository";
import {
  deleteMalwareLookupSession,
  getMalwareLookupSessionById,
  listMalwareLookupHistory,
  upsertMalwareLookupSession,
  type MalwareLookupSessionRecord,
} from "./malware-lookup-repository";
import { mergeIdeHistory, type IdeHistoryEntry } from "./history-entry";
import {
  getIdeCveAssessmentCache,
  upsertIdeCveAssessmentCache,
} from "@/lib/persistence/repositories/ide-cve-assessment-cache";
import { normalizeCveId } from "@/lib/platform-feeds/cve-id";
import type { IdeBulkLookupRow } from "./bulk-lookup";
import {
  bulkLookupRowFromSession,
  BULK_LOOKUP_CONCURRENCY,
  mapWithConcurrency,
} from "./bulk-lookup";
import {
  assertUsageAllowed,
  getIdeTenantContext,
  getUsageSummaryForUser,
  recordUsageEvent,
} from "./usage";
import { buildIdeBriefToolContext } from "./brief-context";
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
import { countChargeableLookupInputs, parseLookupInput } from "./lookup-quota";
import type { LookupSuggestion } from "./lookup-suggest";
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
  performBuildLookupReport,
  performGenerateLookupReport,
  performGetLookupSession,
  performLookup,
  performLookupHistory,
  performSuggestLookup,
  runLookupEnrichment,
  withLookupDerivedView,
} from "./lookup-ops";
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

/** Mint a short-lived proof so Lookup testers can NextAuth-switch into Acme demo personas. */
export async function ideMintDemoSwitchProofAction(personaId: string): Promise<{ proof: string }> {
  const { session } = await requireIdeSession();
  const liveSession = await getServerSession(authOptions);
  const flagged =
    liveSession?.canAccessDemoLogin === true ||
    (await withAuthLookupContext(session.userId, async () => {
      const { getDb } = await import("@/lib/db/transaction-context");
      const row = await getDb().user.findFirst({
        where: { id: session.userId },
        select: { canAccessDemoLogin: true },
      });
      return row?.canAccessDemoLogin === true;
    }));
  if (!flagged) throw new Error("Enterprise demo is not enabled for this account");

  const { mintDemoSwitchProof } = await import("@/lib/auth/demo-switch-proof");
  return { proof: mintDemoSwitchProof({ actorId: session.userId, personaId }) };
}

async function runEnrichment(
  tenantId: string,
  type: IndicatorType,
  value: string,
  options?: { bypassCache?: boolean }
) {
  return runLookupEnrichment(tenantId, type, value, options);
}

/**
 * Expand a node in the relationship graph: enrich the given indicator (cache-first
 * — no vendor call when it was pulled in the last 7 days) and return its related
 * peers. Gated by the daily lookup cap so graph exploration can't run unbounded,
 * but not itself billed as a lookup.
 */
export async function ideExpandRelatedAction(input: {
  value: string;
  type: IndicatorType;
}): Promise<{ related: RelatedIndicator[] }> {
  const { session, ctx } = await requireIdeSession();
  await assertUsageAllowed(session.userId, "lookup");
  const enrichment = await runLookupEnrichment(ctx.tenantId, input.type, input.value);
  return { related: collectRelatedIndicators(enrichment) };
}

export async function ideSignUpAction(input: IdeSignupInput) {
  return signUpIdeAccount(input);
}

export async function ideVerifyEmailAction(token: string) {
  const result = await verifyEmailToken(token);
  if (!result) throw new Error("Invalid or expired verification link");

  // First unlock via email — fire ops + welcome. Skip when phone already unlocked.
  const profile = await withAuthLookupContext(result.userId, async () => {
    const { getDb } = await import("@/lib/db/transaction-context");
    return getDb().user.findFirst({
      where: { id: result.userId },
      select: {
        id: true,
        tenantId: true,
        email: true,
        fullName: true,
        passwordHash: true,
        phoneVerifiedAt: true,
        tenant: { select: { idePlan: true } },
      },
    });
  });

  if (profile && !profile.phoneVerifiedAt) {
    const { fireLookupFirstUnlockNotifications } = await import(
      "@/lib/ide/lookup-first-unlock"
    );
    await fireLookupFirstUnlockNotifications({
      userId: profile.id,
      tenantId: profile.tenantId,
      email: profile.email,
      fullName: profile.fullName,
      idePlan: profile.tenant?.idePlan,
      verifyChannel: "email",
      isOauthAccount: !profile.passwordHash,
    });
  }

  return result;
}

export async function ideVerifyPhoneAction(code: string) {
  const { session, ctx } = await requireIdeSession();
  const wasAlreadyVerified = Boolean(ctx.phoneVerifiedAt);
  const accountAlreadyUnlocked = Boolean(ctx.emailVerifiedAt || ctx.phoneVerifiedAt);
  const result = await verifyPhoneOtp(session.userId, code);
  if (!result) throw new Error("Invalid or expired verification code");

  // Google / SSO-only accounts: treating phone verify as full unlock also marks
  // email verified (Google already asserted the address).
  const profile = await withAuthLookupContext(session.userId, async () => {
    const { getDb } = await import("@/lib/db/transaction-context");
    const row = await getDb().user.findFirst({
      where: { id: session.userId },
      select: {
        passwordHash: true,
        emailVerifiedAt: true,
        email: true,
        fullName: true,
        tenant: { select: { idePlan: true } },
      },
    });
    if (row && !row.passwordHash && !row.emailVerifiedAt) {
      await getDb().user.update({
        where: { id: session.userId },
        data: { emailVerifiedAt: new Date() },
      });
    }
    return row;
  });

  // First unlock via phone — ops + welcome once they can access.
  if (!wasAlreadyVerified && !accountAlreadyUnlocked && profile) {
    const { fireLookupFirstUnlockNotifications } = await import(
      "@/lib/ide/lookup-first-unlock"
    );
    await fireLookupFirstUnlockNotifications({
      userId: session.userId,
      tenantId: ctx.tenantId,
      email: profile.email,
      fullName: profile.fullName,
      idePlan: profile.tenant?.idePlan,
      verifyChannel: "phone",
      isOauthAccount: !profile.passwordHash,
    });
  }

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

/** Collect phone, text OTP; on SMS failure email a verification link as backup. */
export async function ideSetPhoneAndSendOtpAction(phoneRaw: string): Promise<{
  maskedPhone: string;
  message: string;
  smsDelivered: boolean;
  emailBackupSent: boolean;
  devCode?: string;
  devLink?: string;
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

  const dual = await sendPhoneOtpWithEmailBackup({
    userId: session.userId,
    phone,
    tenantId: ctx.tenantId,
  });
  return {
    maskedPhone: maskPhoneNumber(phone),
    message: dual.message,
    smsDelivered: dual.smsDelivered,
    emailBackupSent: dual.emailBackupSent,
    devCode: dual.devCode,
    devLink: dual.devLink,
  };
}

export async function ideConsumeOauthCheckoutAction(): Promise<{ path: string | null }> {
  await requireIdeSession();
  const { consumeLookupOauthCheckoutPath } = await import(
    "@/lib/auth/lookup-oauth-signup-intent"
  );
  return { path: await consumeLookupOauthCheckoutPath() };
}

export async function ideResendVerificationAction(): Promise<{
  message: string;
  emailDelivered: boolean;
  smsBackupSent: boolean;
  devLink?: string;
  devCode?: string;
  maskedPhone?: string;
}> {
  const { session, ctx } = await requireIdeSession();
  if (ctx.emailVerifiedAt) {
    return {
      message: "Email is already verified.",
      emailDelivered: true,
      smsBackupSent: false,
    };
  }
  const dual = await sendEmailWithPhoneBackup({
    userId: session.userId,
    tenantId: ctx.tenantId,
  });
  return {
    message: dual.message,
    emailDelivered: dual.emailDelivered,
    smsBackupSent: dual.smsBackupSent,
    devLink: dual.devLink,
    devCode: dual.devCode,
    maskedPhone: dual.maskedPhone,
  };
}

export async function ideResendPhoneVerificationAction(): Promise<{
  message: string;
  smsDelivered: boolean;
  emailBackupSent: boolean;
  devCode?: string;
  devLink?: string;
  maskedPhone?: string;
}> {
  const { session, ctx } = await requireIdeSession();
  if (ctx.phoneVerifiedAt) {
    return {
      message: "Phone is already verified.",
      smsDelivered: true,
      emailBackupSent: false,
    };
  }
  const { getDb } = await import("@/lib/db/transaction-context");
  const user = await withAuthLookupContext(session.userId, async () =>
    getDb().user.findFirst({
      where: { id: session.userId },
      select: { phone: true },
    })
  );
  if (!user?.phone) throw new Error("No phone number on this account");

  const dual = await sendPhoneOtpWithEmailBackup({
    userId: session.userId,
    phone: user.phone,
    tenantId: ctx.tenantId,
  });
  return {
    message: dual.message,
    smsDelivered: dual.smsDelivered,
    emailBackupSent: dual.emailBackupSent,
    devCode: dual.devCode,
    devLink: dual.devLink,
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

export async function ideHistoryAction(): Promise<IdeHistoryEntry[]> {
  const { ctx } = await requireIdeSession();
  // Share ONE tenant transaction across all three reads. Each list* helper is
  // re-entrant on withTenantContext (reuses the active tx), so this collapses
  // three concurrent interactive transactions — which intermittently exhausted
  // the pool / hit the acquisition timeout ("Couldn't load history") — into a
  // single connection. Queries run sequentially: a Prisma interactive tx does
  // not allow concurrent queries on the same client. All three are fast indexed
  // reads (take 50, ordered by lastViewedAt), well within the 5s window.
  return withTenantContext(ctx.tenantId, async () => {
    const indicators = await performLookupHistory({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
    });
    const cves = await listCveLookupHistory({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
    });
    const malware = await listMalwareLookupHistory({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
    });
    return mergeIdeHistory(indicators, cves, malware);
  });
}

export async function ideRemoveHistoryAction(input: {
  kind: "indicator" | "cve" | "malware";
  sessionId: string;
}): Promise<void> {
  const { session, ctx } = await requireIdeSession();
  const args = {
    tenantId: ctx.tenantId,
    userId: session.userId,
    sessionId: input.sessionId,
  };
  const removed =
    input.kind === "cve"
      ? await deleteCveLookupSession(args)
      : input.kind === "malware"
        ? await deleteMalwareLookupSession(args)
        : await deleteLookupSession(args);
  if (!removed) throw new Error("Lookup session not found");
}

/** Reopen a CVE history row — free (session already exists). */
export async function ideGetCveSessionAction(
  sessionId: string
): Promise<CveLookupSessionRecord | null> {
  const { session, ctx } = await requireIdeSession();
  const existing = await getCveLookupSessionById(
    ctx.tenantId,
    session.userId,
    sessionId
  );
  if (!existing) return null;
  if (existing.dossier?.found) return existing;

  const dossier = await loadCveDossierForAction(existing.cveId, ctx.tenantId);
  return upsertCveLookupSession({
    tenantId: ctx.tenantId,
    userId: session.userId,
    cveId: existing.cveId,
    dossier,
  });
}

/** Typeahead over user history and the shared vendor enrichment cache — no billing. */
export async function ideSuggestLookupAction(input: {
  prefix: string;
}): Promise<LookupSuggestion[]> {
  const { session, ctx } = await requireIdeSession();
  return performSuggestLookup(
    { tenantId: ctx.tenantId, userId: session.userId },
    input.prefix
  );
}

/** Attach the derived (non-persisted) verdict, traits, and intel profile to a record. */
function withDerivedView(record: LookupSessionRecord): LookupSessionWithVerdict {
  return withLookupDerivedView(record);
}

export async function ideLookupAction(input: {
  value: string;
  indicatorType?: IndicatorType;
  sessionId?: string;
  /** When true, re-query vendors without billing a lookup quota. */
  refresh?: boolean;
}): Promise<LookupSessionWithVerdict> {
  const { session, ctx } = await requireIdeSession();
  return performLookup(
    { tenantId: ctx.tenantId, userId: session.userId },
    input
  );
}

/** Search by CVE — returns a reference dossier (NVD / KEV / EPSS + linked IOCs)
 *  instead of an IOC verdict. Tenant-scoped so linked-indicator lookup is RLS-safe. */
/**
 * Build a CVE dossier for an action. The vendor-key read + linked-indicator DB
 * read each run in their own short tenant-context transaction; the NVD/KEV/EPSS/
 * OTX network I/O runs OUTSIDE any transaction (they'd blow the 5s interactive-
 * transaction budget — see withTenantContext).
 */
async function loadCveDossierForAction(cveId: string, tenantId: string): Promise<CveDossier> {
  const otxApiKey = await withTenantContext(tenantId, () =>
    resolveServerCredentialsForKind(tenantId, "alienvault_otx", []).then((c) => c.apiKey)
  );
  return buildCveDossier(cveId, {
    otxApiKey,
    loadLinks: (id) => withTenantContext(tenantId, () => loadLinkedIndicatorsFromDb(id)),
  });
}

export async function ideCveDossierAction(input: {
  cveId: string;
}): Promise<{ dossier: CveDossier; sessionId: string }> {
  const { session, ctx } = await requireIdeSession();
  const cveId = normalizeCveId(input.cveId);
  const existing = await getCveLookupSession(ctx.tenantId, session.userId, cveId);
  // First search burns one shared Usage unit (same pool as IOC lookups).
  // Reopening an existing CVE session is free, matching indicator history.
  if (!existing) {
    await assertUsageAllowed(session.userId, "lookup");
  }

  const dossier = await loadCveDossierForAction(cveId, ctx.tenantId);
  const record = await upsertCveLookupSession({
    tenantId: ctx.tenantId,
    userId: session.userId,
    cveId: dossier.cveId,
    dossier,
  });

  if (!existing) {
    await recordUsageEvent({
      tenantId: ctx.tenantId,
      userId: session.userId,
      kind: "lookup",
      metadata: { cveId: dossier.cveId, kind: "cve" },
    });
  }
  return { dossier, sessionId: record.id };
}

/**
 * On-demand AI assessment for a CVE — cache-first (session → shared cache →
 * LLM). Bundled with the CVE lookup (already metered), like indicator briefs.
 */
export async function ideCveAssessmentAction(input: {
  cveId: string;
}): Promise<CveAssessment | null> {
  const { session, ctx } = await requireIdeSession();
  const cveId = normalizeCveId(input.cveId);

  const existing = await getCveLookupSession(ctx.tenantId, session.userId, cveId);
  if (existing?.assessment) return existing.assessment;

  const cached = await getIdeCveAssessmentCache(cveId);
  if (cached) {
    await upsertCveLookupSession({
      tenantId: ctx.tenantId,
      userId: session.userId,
      cveId,
      assessment: cached,
    });
    return cached;
  }

  const dossier =
    existing?.dossier?.found
      ? existing.dossier
      : await loadCveDossierForAction(cveId, ctx.tenantId);
  if (!dossier.found) return null;

  const assessment = await generateCveAssessment(dossier);
  if (!assessment) return null;

  await upsertIdeCveAssessmentCache({
    cveId,
    assessment,
    lastFetchedByTenantId: ctx.tenantId,
  });
  await upsertCveLookupSession({
    tenantId: ctx.tenantId,
    userId: session.userId,
    cveId,
    dossier,
    assessment,
  });
  return assessment;
}

/** Resolve the abuse.ch Auth-Key (used by ThreatFox + MalwareBazaar). */
async function resolveAbuseChKey(tenantId: string): Promise<string | undefined> {
  return withTenantContext(tenantId, () =>
    resolveServerCredentialsForKind(tenantId, "abuse_ch", []).then((c) => c.apiKey)
  );
}

/** Search by malware family — ThreatFox catalog resolution → live IOCs + samples.
 *  Found families persist as a session so they appear in history and can reopen. */
export async function ideMalwareDossierAction(input: {
  query: string;
}): Promise<{ dossier: MalwareDossier; sessionId: string | null }> {
  const { session, ctx } = await requireIdeSession();
  const apiKey = await resolveAbuseChKey(ctx.tenantId);
  const dossier = await buildMalwareDossier(input.query, { apiKey });
  if (!dossier.found || !dossier.family) {
    return { dossier, sessionId: null };
  }
  const record = await upsertMalwareLookupSession({
    tenantId: ctx.tenantId,
    userId: session.userId,
    familyId: dossier.family.id,
    familyName: dossier.family.printable,
    dossier,
  });
  return { dossier, sessionId: record.id };
}

/** Reopen a malware history row — free (session already exists). */
export async function ideGetMalwareSessionAction(
  sessionId: string
): Promise<MalwareLookupSessionRecord | null> {
  const { session, ctx } = await requireIdeSession();
  return getMalwareLookupSessionById(ctx.tenantId, session.userId, sessionId);
}

/** On-demand AI assessment for a malware family — web-search grounded synthesis. */
export async function ideMalwareAssessmentAction(input: {
  query: string;
}): Promise<CveAssessment | null> {
  const { ctx } = await requireIdeSession();
  const apiKey = await resolveAbuseChKey(ctx.tenantId);
  const dossier = await buildMalwareDossier(input.query, { apiKey });
  if (!dossier.found) return null;
  return generateMalwareAssessment(dossier);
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
  return performGetLookupSession(
    { tenantId: ctx.tenantId, userId: session.userId },
    sessionId
  );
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
  return performBuildLookupReport(
    { tenantId, userId },
    sessionId,
    reportSensitivity,
    (id) => ideEnsureBriefAction(id)
  );
}

export async function ideGenerateReportAction(
  sessionId: string,
  reportSensitivity?: import("@/lib/types").Sensitivity
) {
  const { session, ctx } = await requireIdeSession();
  return performGenerateLookupReport(
    { tenantId: ctx.tenantId, userId: session.userId },
    sessionId,
    reportSensitivity,
    (id) => ideEnsureBriefAction(id)
  );
}

/** Return the owner's active share for a session, if one exists. */
export async function ideGetActiveShareLinkAction(sessionId: string) {
  const { session, ctx } = await requireIdeSession();
  return findActiveShareForSession(ctx.tenantId, session.userId, sessionId);
}

/**
 * Create a public read-only share link for a lookup report.
 * Reuses an existing active link for the same session (no extra report quota).
 */
export async function ideCreateShareLinkAction(
  sessionId: string,
  reportSensitivity?: import("@/lib/types").Sensitivity
) {
  const { session, ctx } = await requireIdeSession();
  const existing = await findActiveShareForSession(ctx.tenantId, session.userId, sessionId);
  if (existing) return existing;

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
