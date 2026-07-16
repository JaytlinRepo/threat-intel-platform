"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { BillingIntervalToggle } from "@/components/ide/billing-interval-toggle";
import { PlanPaymentForm } from "@/components/stripe/plan-payment-form";
import { BrandMarkButton } from "@/components/shell/brand-mark";
import { ideStartEmbeddedCheckoutAction } from "@/lib/ide/actions";
import { IDE_PLAN_LABEL, normalizeIdePlan, type IdePlan } from "@/lib/ide/plans";
import {
  LOOKUP_ACCOUNT_USAGE_PATH,
  LOOKUP_HOME_PATH,
  lookupBillingPayPath,
} from "@/lib/lookup-product";
import {
  formatPlanPrice,
  normalizeBillingInterval,
  type BillingInterval,
} from "@/lib/stripe/pricing";

type PaymentSecrets = {
  clientSecret: string;
  subscriptionId: string;
  publishableKey: string;
};

function parsePlan(raw: string | null): IdePlan | null {
  if (!raw) return null;
  const plan = normalizeIdePlan(raw);
  return plan === "free" ? null : plan;
}

export function BillingPayClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const plan = parsePlan(searchParams.get("plan"));
  const interval = normalizeBillingInterval(
    searchParams.get("interval") as BillingInterval | null
  );

  const [secrets, setSecrets] = useState<PaymentSecrets | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!plan) {
      setError("Choose a paid plan to continue.");
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setSecrets(null);
    void ideStartEmbeddedCheckoutAction(plan, interval)
      .then((result) => {
        if (!cancelled) setSecrets(result);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [plan, interval]);

  function setBillingInterval(next: BillingInterval) {
    if (!plan || next === interval) return;
    setSecrets(null);
    router.replace(lookupBillingPayPath(plan, next));
  }

  return (
    <div className="flex min-h-screen flex-col bg-transparent text-foreground">
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-foreground/10 px-4 md:px-6">
        <BrandMarkButton onClick={() => router.push(LOOKUP_HOME_PATH)} />
        <Link
          href={LOOKUP_ACCOUNT_USAGE_PATH}
          className="text-[13px] text-foreground/70 hover:text-foreground"
        >
          Cancel
        </Link>
      </header>

      <main className="mx-auto w-full max-w-lg flex-1 px-4 py-10 md:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[22px] font-medium">Complete your subscription</h1>
            {plan ? (
              <p className="mt-2 text-[14px] text-foreground/70">
                {IDE_PLAN_LABEL[plan]}
                {formatPlanPrice(plan, interval)
                  ? ` · ${formatPlanPrice(plan, interval)}`
                  : null}
                . Payment stays on this site — card details are handled by Stripe.
              </p>
            ) : (
              <p className="mt-2 text-[14px] text-foreground/70">
                Select a plan from account usage, then return here to pay.
              </p>
            )}
          </div>
          {plan ? (
            <BillingIntervalToggle
              value={interval}
              onChange={setBillingInterval}
            />
          ) : null}
        </div>

        <div className="mt-8 rounded-xl border border-foreground/10 bg-foreground/[0.03] p-5">
          {loading && (
            <div className="flex items-center gap-2 text-[13px] text-foreground/70">
              <Loader2 className="h-4 w-4 animate-spin" />
              Preparing secure payment…
            </div>
          )}
          {!loading && error && (
            <div className="space-y-3">
              <p className="text-[13px] text-red-800 dark:text-red-100/90">{error}</p>
              <Link
                href={LOOKUP_ACCOUNT_USAGE_PATH}
                className="inline-block text-[13px] text-[hsl(var(--brand-cyan))] hover:underline"
              >
                Back to plan & usage
              </Link>
            </div>
          )}
          {!loading && !error && secrets && plan && (
            <PlanPaymentForm
              key={`${plan}-${interval}-${secrets.subscriptionId}`}
              clientSecret={secrets.clientSecret}
              publishableKey={secrets.publishableKey}
              subscriptionId={secrets.subscriptionId}
              plan={plan}
              interval={interval}
            />
          )}
        </div>
      </main>
    </div>
  );
}
