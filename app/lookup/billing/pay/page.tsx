import { Suspense } from "react";
import { BillingPayClient } from "@/components/stripe/billing-pay-client";

export const dynamic = "force-dynamic";

export default function BillingPayPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-[13px] text-[#D6D8D8]/70">
          Loading payment…
        </div>
      }
    >
      <BillingPayClient />
    </Suspense>
  );
}
