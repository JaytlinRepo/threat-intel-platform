"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import {
  dismissLookupWelcome,
  shouldShowLookupWelcome,
} from "@/lib/ide/lookup-welcome-state";
import {
  LOOKUP_ACCOUNT_USAGE_PATH,
  LOOKUP_PRODUCT_NAME,
} from "@/lib/lookup-product";

/** First-run welcome card after verified Lookup signup (URL ?welcome=1). */
export function LookupWelcomePanel() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);
  const billingSuccess = searchParams.get("billing") === "success";

  useEffect(() => {
    setOpen(shouldShowLookupWelcome(searchParams));
  }, [searchParams]);

  function close() {
    dismissLookupWelcome();
    setOpen(false);
    const next = new URLSearchParams(searchParams.toString());
    next.delete("welcome");
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  }

  if (!open) return null;

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center p-4 md:p-6">
      <div className="pointer-events-auto w-full max-w-lg rounded-xl border border-foreground/15 bg-[#0F1523]/95 p-5 shadow-xl backdrop-blur-md">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[12px] uppercase tracking-[0.16em] text-foreground/55">
              Welcome to {LOOKUP_PRODUCT_NAME}
            </p>
            <h2 className="mt-1 text-[20px] font-medium tracking-[-0.02em] text-foreground">
              Your account is ready
            </h2>
          </div>
          <button
            type="button"
            onClick={close}
            className="rounded-md p-1.5 text-foreground/55 hover:bg-foreground/[0.06] hover:text-foreground"
            aria-label="Dismiss welcome"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-[14px] leading-relaxed text-foreground/75">
          Paste an IP, domain, URL, or hash in the search bar to pull multi-vendor
          enrichment. Open a result for sourced claims, then use the agent rail when you want
          help framing the next question.
        </p>

        {billingSuccess ? (
          <p className="mt-3 rounded-md border border-emerald-400/20 bg-emerald-500/[0.06] px-3 py-2 text-[13px] text-emerald-100/90">
            Payment received — your paid plan will update shortly.{" "}
            <Link href={LOOKUP_ACCOUNT_USAGE_PATH} className="underline hover:text-emerald-50">
              View plan &amp; usage
            </Link>
          </p>
        ) : null}

        <ol className="mt-4 list-decimal space-y-1.5 pl-5 text-[13px] text-foreground/70">
          <li>Run one lookup from your current queue or a known indicator.</li>
          <li>Review Source resources and agreement on the detail view.</li>
          <li>Ask the agent a bounded follow-up — you decide what to keep.</li>
        </ol>

        <button
          type="button"
          onClick={close}
          className="mt-5 w-full rounded-md bg-primary px-4 py-2.5 text-[14px] font-medium text-primary-foreground hover:bg-primary/90"
        >
          Start researching
        </button>
      </div>
    </div>
  );
}
