import { Suspense } from "react";
import { BillingPayClient } from "@/components/stripe/billing-pay-client";

export const dynamic = "force-dynamic";

export default function BillingPayPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-[13px] text-foreground/70">
          Loading payment…
        </div>
      }
    >
      <BillingPayClient />
    </Suspense>
  );
}
