"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useCurrentUser } from "@/components/ops/use-current-user";
import { EnrollCustomerSuccess } from "@/components/ops/enroll-customer-success";
import {
  OPS_FORM_INPUT_CLASS,
  OpsErrorBanner,
  OpsFormField,
  OpsInfoBanner,
  OpsPageHeader,
} from "@/components/ops/ops-detail-shared";
import {
  enrollCustomerAction,
  isCustomerEnrollmentAvailableAction,
  previewCustomerSlugAction,
} from "@/lib/ops/customer-actions";
import type { EnrolledCustomerResult } from "@/lib/ops/customer-enrollment";
import { slugifyCustomerName } from "@/lib/ops/customer-slug";
import { CUSTOMER_TENANT_ADMIN_HINT } from "@/lib/copy/admin-terminology";
import { BRAND_NAME } from "@/lib/brand";
import { formatEnterpriseSeatPrice } from "@/lib/stripe/enterprise-pricing";
import { ArrowLeft } from "lucide-react";

const REGIONS = [
  "East US 2",
  "West US 2",
  "Central US",
  "North Europe",
  "West Europe",
  "Southeast Asia",
] as const;

export default function EnrollCustomerPage() {
  const user = useCurrentUser();

  const [companyName, setCompanyName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [region, setRegion] = useState<string>(REGIONS[0]);
  const [subscriptionId, setSubscriptionId] = useState("");
  const [adminFullName, setAdminFullName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [seedMode, setSeedMode] = useState<"empty" | "demo">("empty");
  const [enterpriseTier, setEnterpriseTier] = useState<"pro" | "max">("pro");
  const [enterpriseSeats, setEnterpriseSeats] = useState("1");
  const [billingInterval, setBillingInterval] = useState<"monthly" | "annual">(
    "annual"
  );
  const [stripeCustomerId, setStripeCustomerId] = useState("");
  const [createStripeSubscription, setCreateStripeSubscription] = useState(true);
  const [preview, setPreview] = useState<{
    slug: string;
    tenantId: string;
    available: boolean;
  } | null>(null);
  const [availability, setAvailability] = useState<{
    persistence: boolean;
    dedicatedMode: boolean;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<EnrolledCustomerResult | null>(null);

  useEffect(() => {
    if (!user) return;
    void isCustomerEnrollmentAvailableAction({ userId: user.id }).then(setAvailability);
  }, [user]);

  const refreshPreview = useCallback(
    (name: string, manualSlug: string) => {
      if (!user) return;
      const effectiveSlug = manualSlug || slugifyCustomerName(name);
      if (!effectiveSlug) {
        setPreview(null);
        return;
      }
      void previewCustomerSlugAction({
        userId: user.id,
        companyName: effectiveSlug,
      }).then(setPreview);
    },
    [user]
  );

  useEffect(() => {
    if (!slugTouched && companyName) {
      const auto = slugifyCustomerName(companyName);
      setSlug(auto);
      refreshPreview(companyName, auto);
    } else {
      refreshPreview(companyName, slug);
    }
  }, [companyName, slug, slugTouched, refreshPreview]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setSubmitting(true);
    try {
      const enrolled = await enrollCustomerAction({
        userId: user.id,
        companyName,
        slug: slug || slugifyCustomerName(companyName),
        region,
        subscriptionId: subscriptionId || undefined,
        adminFullName,
        adminEmail,
        seedMode,
        enterpriseTier,
        enterpriseSeats: Math.max(1, Number.parseInt(enterpriseSeats, 10) || 1),
        stripeCustomerId: stripeCustomerId.trim() || undefined,
        billingInterval,
        createStripeSubscription,
      });
      setResult(enrolled);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  if (!user) {
    return (
      <div className="flex min-h-[30vh] items-center justify-center text-[14px] text-foreground/70">
        Loading…
      </div>
    );
  }

  if (result) {
    return <EnrollCustomerSuccess result={result} />;
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <Link
        href="/ops/customers"
        className="inline-flex items-center gap-1.5 text-[15px] text-foreground/70 hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        All customers
      </Link>

      <OpsPageHeader
        title="Enroll customer"
        description={`Creates the customer tenant and their first tenant admin in Postgres. ${CUSTOMER_TENANT_ADMIN_HINT}`}
      />

      {availability && !availability.persistence && (
        <OpsInfoBanner
          tone="amber"
          message="DATABASE_URL is not set — enrollment will fail until persistence is enabled."
        />
      )}

      <form onSubmit={onSubmit} className="space-y-5 rounded-xl border border-foreground/10 bg-card p-6">
        <OpsFormField label="Company name" required>
          <input
            className={OPS_FORM_INPUT_CLASS}
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="Contoso Financial"
            required
          />
        </OpsFormField>

        <OpsFormField label="Slug" hint="Used in tenant id: tenant_{slug}_prod" required>
          <input
            className={OPS_FORM_INPUT_CLASS}
            value={slug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(slugifyCustomerName(e.target.value));
            }}
            placeholder="contoso"
            required
          />
          {preview && (
            <p className="mt-1.5 font-mono text-[13px] text-foreground/70">
              {preview.tenantId}
              {preview.available ? (
                <span className="ml-2 text-emerald-400">available</span>
              ) : (
                <span className="ml-2 text-red-700 dark:text-red-300">already taken</span>
              )}
            </p>
          )}
        </OpsFormField>

        <OpsFormField label="Azure region">
          <select
            className={OPS_FORM_INPUT_CLASS}
            value={region}
            onChange={(e) => setRegion(e.target.value)}
          >
            {REGIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </OpsFormField>

        <OpsFormField label="Subscription ID" hint="Optional — auto-generated if blank">
          <input
            className={OPS_FORM_INPUT_CLASS}
            value={subscriptionId}
            onChange={(e) => setSubscriptionId(e.target.value)}
            placeholder="sub-contoso-prod-…"
          />
        </OpsFormField>

        <hr className="border-foreground/10" />

        <OpsFormField label="Tenant admin full name" required>
          <input
            className={OPS_FORM_INPUT_CLASS}
            value={adminFullName}
            onChange={(e) => setAdminFullName(e.target.value)}
            placeholder="Alex Morgan"
            required
          />
        </OpsFormField>

        <OpsFormField
          label="Tenant admin email"
          hint={`Customer sign-in — not ${BRAND_NAME} platform access`}
          required
        >
          <input
            type="email"
            className={OPS_FORM_INPUT_CLASS}
            value={adminEmail}
            onChange={(e) => setAdminEmail(e.target.value)}
            placeholder="alex.morgan@contoso.com"
            required
          />
        </OpsFormField>

        <OpsFormField
          label="Seat catalog"
          hint="Per-seat Pro/Max list rates. Soft usage allotments; overages bill via Stripe meters."
        >
          <div className="flex flex-wrap items-center gap-4 text-[14px] text-foreground">
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="enterpriseTier"
                checked={enterpriseTier === "pro"}
                onChange={() => setEnterpriseTier("pro")}
              />
              Enterprise Pro ({formatEnterpriseSeatPrice("pro", "monthly")})
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="enterpriseTier"
                checked={enterpriseTier === "max"}
                onChange={() => setEnterpriseTier("max")}
              />
              Enterprise Max ({formatEnterpriseSeatPrice("max", "monthly")})
            </label>
          </div>
        </OpsFormField>

        <OpsFormField label="Seats" hint="Licensed seat count for included soft allotment">
          <input
            type="number"
            min={1}
            className={OPS_FORM_INPUT_CLASS}
            value={enterpriseSeats}
            onChange={(e) => setEnterpriseSeats(e.target.value)}
            required
          />
        </OpsFormField>

        <OpsFormField label="Billing interval" hint="Licensed seat price cadence">
          <div className="flex gap-4 text-[14px] text-foreground">
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="billingInterval"
                checked={billingInterval === "monthly"}
                onChange={() => setBillingInterval("monthly")}
              />
              Monthly
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="billingInterval"
                checked={billingInterval === "annual"}
                onChange={() => setBillingInterval("annual")}
              />
              Annual
            </label>
          </div>
        </OpsFormField>

        <OpsFormField
          label="Stripe customer ID"
          hint="Optional — leave blank to create a cus_… when bootstrapping the subscription"
        >
          <input
            className={OPS_FORM_INPUT_CLASS}
            value={stripeCustomerId}
            onChange={(e) => setStripeCustomerId(e.target.value)}
            placeholder="cus_…"
          />
        </OpsFormField>

        <label className="flex items-start gap-3 text-[14px] text-foreground/80">
          <input
            type="checkbox"
            className="mt-1"
            checked={createStripeSubscription}
            onChange={(e) => setCreateStripeSubscription(e.target.checked)}
          />
          <span>
            Create Stripe subscription now (licensed seats + metered overage items,
            invoice collection). Uncheck to enroll without billing.
          </span>
        </label>

        <OpsFormField label="Initial data">
          <div className="flex gap-4 text-[14px] text-foreground">
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="seedMode"
                checked={seedMode === "empty"}
                onChange={() => setSeedMode("empty")}
              />
              Empty (production-shaped)
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="seedMode"
                checked={seedMode === "demo"}
                onChange={() => setSeedMode("demo")}
              />
              Demo walkthrough dataset
            </label>
          </div>
        </OpsFormField>

        {error && <OpsErrorBanner message={error} />}

        <button
          type="submit"
          disabled={submitting || !preview?.available || !availability?.persistence}
          className="w-full rounded-lg bg-[hsl(var(--brand-cyan))] py-2.5 text-[15px] font-medium text-[#0B0F10] disabled:opacity-40"
        >
          {submitting ? "Enrolling…" : "Create customer"}
        </button>
      </form>
    </div>
  );
}
