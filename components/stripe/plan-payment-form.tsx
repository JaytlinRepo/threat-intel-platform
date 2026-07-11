"use client";

import { useState } from "react";
import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import { loadStripe, type Appearance, type Stripe } from "@stripe/stripe-js";
import { Loader2 } from "lucide-react";
import { ideConfirmSubscriptionPaymentAction } from "@/lib/ide/actions";
import { IDE_PLAN_LABEL, type IdePlan } from "@/lib/ide/plans";
import { formatPlanPrice, type BillingInterval } from "@/lib/stripe/pricing";
import { LOOKUP_HOME_PATH } from "@/lib/lookup-product";

const PAYMENT_APPEARANCE: Appearance = {
  theme: "night",
  variables: {
    colorPrimary: "#D6D8D8",
    colorBackground: "#121820",
    colorText: "#D6D8D8",
    colorTextSecondary: "rgba(214, 216, 216, 0.7)",
    colorDanger: "#fca5a5",
    fontFamily: "ui-sans-serif, system-ui, sans-serif",
    borderRadius: "8px",
    spacingUnit: "4px",
  },
};

function PlanPaymentSubmit({
  subscriptionId,
  plan,
  interval,
}: {
  subscriptionId: string;
  plan: IdePlan;
  interval: BillingInterval;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!stripe || !elements || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await stripe.confirmPayment({
        elements,
        redirect: "if_required",
        confirmParams: {
          return_url: `${window.location.origin}${LOOKUP_HOME_PATH}?welcome=1&billing=success`,
        },
      });
      if (result.error) {
        setError(result.error.message ?? "Payment failed");
        setBusy(false);
        return;
      }

      let attempts = 0;
      while (attempts < 5) {
        try {
          await ideConfirmSubscriptionPaymentAction(subscriptionId);
          window.location.href = `${LOOKUP_HOME_PATH}?welcome=1&billing=success`;
          return;
        } catch {
          attempts += 1;
          await new Promise((resolve) => setTimeout(resolve, 600));
        }
      }
      // Webhook may still apply the plan — send them home with success hint.
      window.location.href = `${LOOKUP_HOME_PATH}?welcome=1&billing=success`;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  const priceLabel = formatPlanPrice(plan, interval);

  return (
    <form onSubmit={(event) => void onSubmit(event)} className="space-y-5">
      <PaymentElement options={{ layout: "tabs" }} />
      {error && <p className="text-[13px] text-red-100/90">{error}</p>}
      <button
        type="submit"
        disabled={!stripe || !elements || busy}
        className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#D6D8D8] px-4 py-2.5 text-[14px] font-medium text-[#0B1018] hover:bg-white disabled:opacity-60"
      >
        {busy ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Processing…
          </>
        ) : (
          `Subscribe to ${IDE_PLAN_LABEL[plan]}${priceLabel ? ` · ${priceLabel}` : ""}`
        )}
      </button>
    </form>
  );
}

export function PlanPaymentForm({
  clientSecret,
  publishableKey,
  subscriptionId,
  plan,
  interval,
}: {
  clientSecret: string;
  publishableKey: string;
  subscriptionId: string;
  plan: IdePlan;
  interval: BillingInterval;
}) {
  const [stripePromise] = useState<Promise<Stripe | null>>(() =>
    loadStripe(publishableKey)
  );

  return (
    <Elements
      stripe={stripePromise}
      options={{
        clientSecret,
        appearance: PAYMENT_APPEARANCE,
      }}
    >
      <PlanPaymentSubmit
        subscriptionId={subscriptionId}
        plan={plan}
        interval={interval}
      />
    </Elements>
  );
}
