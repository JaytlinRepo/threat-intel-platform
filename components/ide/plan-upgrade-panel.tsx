"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Loader2 } from "lucide-react";
import { BillingIntervalToggle } from "@/components/ide/billing-interval-toggle";
import {
  ideBillingPortalAction,
  ideChangePlanAction,
  ideBillingContextAction,
} from "@/lib/ide/actions";
import { isIdePlanDowngrade, isIdePlanUpgrade } from "@/lib/ide/plan-upgrade";
import {
  IDE_PLAN_LABEL,
  IDE_PLAN_SUMMARY,
  type IdePlan,
} from "@/lib/ide/plans";
import { lookupBillingPayPath } from "@/lib/lookup-product";
import {
  formatPlanPrice,
  formatPlanPriceOptions,
  type BillingInterval,
} from "@/lib/stripe/pricing";
import { cn } from "@/lib/utils";

const PLAN_DETAILS: IdePlan[] = ["free", "pro", "max"];

type BillingContext = Awaited<ReturnType<typeof ideBillingContextAction>>;

export function PlanUpgradePanel({
  currentPlan,
  onChanged,
}: {
  currentPlan: IdePlan;
  onChanged: () => void;
}) {
  const { update } = useSession();
  const router = useRouter();
  const [busyPlan, setBusyPlan] = useState<IdePlan | null>(null);
  const [portalBusy, setPortalBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [billing, setBilling] = useState<BillingContext | null>(null);
  const [billingInterval, setBillingInterval] = useState<BillingInterval>("monthly");

  useEffect(() => {
    ideBillingContextAction()
      .then(setBilling)
      .catch(() =>
        setBilling({
          stripeEnabled: false,
          stripeCustomerId: null,
          stripeSubscriptionId: null,
          billingStatus: null,
          billingPeriodEnd: null,
        })
      );
  }, [currentPlan]);

  async function changePlan(targetPlan: IdePlan) {
    if (busyPlan) return;
    setError(null);
    setSuccess(null);
    setBusyPlan(targetPlan);
    try {
      if (billing?.stripeEnabled && isIdePlanUpgrade(currentPlan, targetPlan)) {
        router.push(lookupBillingPayPath(targetPlan, billingInterval));
        return;
      }
      if (
        billing?.stripeEnabled &&
        billing.stripeSubscriptionId &&
        isIdePlanDowngrade(currentPlan, targetPlan)
      ) {
        const { url } = await ideBillingPortalAction();
        window.location.href = url;
        return;
      }

      const result = await ideChangePlanAction(targetPlan);
      await update();
      const verb = result.direction === "upgrade" ? "Upgraded" : "Downgraded";
      setSuccess(
        `${verb} from ${IDE_PLAN_LABEL[result.previousPlan]} to ${IDE_PLAN_LABEL[result.plan]}. New limits apply immediately.`
      );
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyPlan(null);
    }
  }

  async function openBillingPortal() {
    if (portalBusy) return;
    setError(null);
    setPortalBusy(true);
    try {
      const { url } = await ideBillingPortalAction();
      window.location.href = url;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setPortalBusy(false);
    }
  }

  const billingNote = billing?.stripeEnabled
    ? "Paid plans are billed through Stripe (monthly or annual). Upgrades collect payment on this site; plan switches, interval changes, and cancellations use the billing portal."
    : "Change your tier anytime — new limits apply immediately. Billing is not live yet; we will add payment before charging for paid tiers.";

  const hasPaidUpgrade = PLAN_DETAILS.some(
    (planId) => isIdePlanUpgrade(currentPlan, planId) && planId !== "free"
  );
  const showIntervalToggle = billing?.stripeEnabled && hasPaidUpgrade;

  return (
    <div className="rounded-xl border border-foreground/10 bg-foreground/[0.03] p-4">
      <h2 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">Your plan</h2>
      <p className="mt-2 text-[20px] font-medium">{IDE_PLAN_LABEL[currentPlan]}</p>
      {billing?.billingStatus && billing.stripeSubscriptionId && (
        <p className="mt-1 text-[12px] text-foreground/60">
          Billing status: {billing.billingStatus.replace("_", " ")}
          {billing.billingPeriodEnd
            ? ` · renews ${new Date(billing.billingPeriodEnd).toLocaleDateString()}`
            : null}
        </p>
      )}
      <p className="mt-1 text-[13px] text-foreground/65">{billingNote}</p>

      {showIntervalToggle && (
        <div className="mt-3">
          <BillingIntervalToggle value={billingInterval} onChange={setBillingInterval} />
        </div>
      )}

      {billing?.stripeEnabled && billing.stripeCustomerId && (
        <button
          type="button"
          disabled={portalBusy}
          onClick={() => void openBillingPortal()}
          className="mt-3 text-[13px] text-[hsl(var(--brand-cyan))] hover:underline disabled:opacity-60"
        >
          {portalBusy ? "Opening billing portal…" : "Manage billing"}
        </button>
      )}

      <ul className="mt-4 space-y-3">
        {PLAN_DETAILS.map((planId) => {
          const isCurrent = planId === currentPlan;
          const isUpgrade = isIdePlanUpgrade(currentPlan, planId);
          const isDowngrade = isIdePlanDowngrade(currentPlan, planId);
          const priceLabel =
            planId !== "free" && billing?.stripeEnabled
              ? isUpgrade
                ? formatPlanPrice(planId, billingInterval)
                : formatPlanPriceOptions(planId)
              : planId !== "free"
                ? formatPlanPriceOptions(planId)
                : null;

          return (
            <li
              key={planId}
              className={cn(
                "rounded-lg border px-3 py-3",
                isCurrent
                  ? "border-[hsl(var(--brand-cyan))]/35 bg-[hsl(var(--brand-cyan))]/[0.06]"
                  : "border-foreground/10 bg-card/40"
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[15px] font-medium text-foreground">
                    {IDE_PLAN_LABEL[planId]}
                    {priceLabel && (
                      <span className="ml-2 text-[13px] font-normal text-foreground/65">
                        {priceLabel}
                      </span>
                    )}
                    {isCurrent && (
                      <span className="ml-2 text-[12px] font-normal text-foreground/60">
                        Current
                      </span>
                    )}
                  </div>
                  {planId !== "free" && (
                    <p className="mt-1 text-[13px] text-foreground/70">
                      {IDE_PLAN_SUMMARY[planId]}
                    </p>
                  )}
                </div>
                {isUpgrade && (
                  <button
                    type="button"
                    disabled={Boolean(busyPlan)}
                    onClick={() => void changePlan(planId)}
                    className="shrink-0 rounded-md bg-primary px-3 py-1.5 text-[13px] font-medium text-primary-foreground hover:bg-white disabled:opacity-60"
                  >
                    {busyPlan === planId ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : billing?.stripeEnabled ? (
                      `Subscribe${priceLabel ? ` · ${priceLabel}` : ""}`
                    ) : (
                      `Upgrade to ${IDE_PLAN_LABEL[planId]}`
                    )}
                  </button>
                )}
                {isDowngrade && (
                  <button
                    type="button"
                    disabled={Boolean(busyPlan)}
                    onClick={() => void changePlan(planId)}
                    className="shrink-0 rounded-md border border-foreground/15 px-3 py-1.5 text-[13px] text-foreground/80 hover:border-foreground/30 hover:text-foreground disabled:opacity-60"
                  >
                    {busyPlan === planId ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : billing?.stripeEnabled && billing.stripeSubscriptionId ? (
                      "Change in billing portal"
                    ) : (
                      `Switch to ${IDE_PLAN_LABEL[planId]}`
                    )}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {error && <p className="mt-4 text-[13px] text-red-100/90">{error}</p>}
      {success && <p className="mt-4 text-[13px] text-emerald-200/90">{success}</p>}
    </div>
  );
}
