"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { Loader2 } from "lucide-react";
import { BillingIntervalToggle } from "@/components/ide/billing-interval-toggle";
import {
  ideBillingPortalAction,
  ideChangePlanAction,
  ideStartCheckoutAction,
  ideBillingContextAction,
} from "@/lib/ide/actions";
import { isIdePlanDowngrade, isIdePlanUpgrade } from "@/lib/ide/plan-upgrade";
import {
  IDE_PLAN_LABEL,
  IDE_PLAN_LIMITS,
  type IdePlan,
} from "@/lib/ide/plans";
import { formatPlanPrice, type BillingInterval } from "@/lib/stripe/pricing";
import { cn } from "@/lib/utils";

const PLAN_DETAILS: { id: IdePlan; summary: string }[] = [
  {
    id: "free",
    summary: `${IDE_PLAN_LIMITS.free.lookups} lookups/day · compare · 7-day history`,
  },
  {
    id: "pro",
    summary: `${IDE_PLAN_LIMITS.pro.lookups} lookups/mo · bulk paste · 90-day history`,
  },
  {
    id: "max",
    summary: `${IDE_PLAN_LIMITS.max.lookups.toLocaleString()} lookups/mo · unlimited briefs & reports`,
  },
];

type BillingContext = Awaited<ReturnType<typeof ideBillingContextAction>>;

export function PlanUpgradePanel({
  currentPlan,
  onChanged,
}: {
  currentPlan: IdePlan;
  onChanged: () => void;
}) {
  const { update } = useSession();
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
        const { url } = await ideStartCheckoutAction(targetPlan, billingInterval);
        window.location.href = url;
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
    ? "Paid plans are billed through Stripe. Upgrades open secure checkout; downgrades and cancellations use the billing portal."
    : "Change your tier anytime — new limits apply immediately. Billing is not live yet; we will add payment before charging for paid tiers.";

  const hasPaidUpgrade = PLAN_DETAILS.some(
    (plan) => isIdePlanUpgrade(currentPlan, plan.id) && plan.id !== "free"
  );

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <h2 className="text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">Your plan</h2>
      <p className="mt-2 text-[20px] font-medium">{IDE_PLAN_LABEL[currentPlan]}</p>
      {billing?.billingStatus && billing.stripeSubscriptionId && (
        <p className="mt-1 text-[12px] text-[#D6D8D8]/60">
          Billing status: {billing.billingStatus.replace("_", " ")}
          {billing.billingPeriodEnd
            ? ` · renews ${new Date(billing.billingPeriodEnd).toLocaleDateString()}`
            : null}
        </p>
      )}
      <p className="mt-1 text-[13px] text-[#D6D8D8]/65">{billingNote}</p>

      {billing?.stripeEnabled && hasPaidUpgrade && (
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
        {PLAN_DETAILS.map((plan) => {
          const isCurrent = plan.id === currentPlan;
          const isUpgrade = isIdePlanUpgrade(currentPlan, plan.id);
          const isDowngrade = isIdePlanDowngrade(currentPlan, plan.id);
          const priceLabel =
            plan.id !== "free" && billing?.stripeEnabled
              ? formatPlanPrice(plan.id, billingInterval)
              : null;

          return (
            <li
              key={plan.id}
              className={cn(
                "rounded-lg border px-3 py-3",
                isCurrent
                  ? "border-[hsl(var(--brand-cyan))]/35 bg-[hsl(var(--brand-cyan))]/[0.06]"
                  : "border-white/10 bg-card/40"
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[15px] font-medium text-[#D6D8D8]">
                    {IDE_PLAN_LABEL[plan.id]}
                    {priceLabel && (
                      <span className="ml-2 text-[13px] font-normal text-[#D6D8D8]/65">
                        {priceLabel}
                      </span>
                    )}
                    {isCurrent && (
                      <span className="ml-2 text-[12px] font-normal text-[#D6D8D8]/60">
                        Current
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[13px] text-[#D6D8D8]/70">{plan.summary}</p>
                </div>
                {isUpgrade && (
                  <button
                    type="button"
                    disabled={Boolean(busyPlan)}
                    onClick={() => void changePlan(plan.id)}
                    className="shrink-0 rounded-md bg-[#D6D8D8] px-3 py-1.5 text-[13px] font-medium text-[#0F1523] hover:bg-white disabled:opacity-60"
                  >
                    {busyPlan === plan.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : billing?.stripeEnabled ? (
                      `Subscribe${priceLabel ? ` · ${priceLabel}` : ""}`
                    ) : (
                      `Upgrade to ${IDE_PLAN_LABEL[plan.id]}`
                    )}
                  </button>
                )}
                {isDowngrade && (
                  <button
                    type="button"
                    disabled={Boolean(busyPlan)}
                    onClick={() => void changePlan(plan.id)}
                    className="shrink-0 rounded-md border border-white/15 px-3 py-1.5 text-[13px] text-[#D6D8D8]/80 hover:border-white/30 hover:text-[#D6D8D8] disabled:opacity-60"
                  >
                    {busyPlan === plan.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : billing?.stripeEnabled && billing.stripeSubscriptionId ? (
                      "Change in billing portal"
                    ) : (
                      `Switch to ${IDE_PLAN_LABEL[plan.id]}`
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
