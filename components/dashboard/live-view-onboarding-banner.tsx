"use client";

import Link from "next/link";
import {
  dismissOnboardingBanner,
} from "@/lib/onboarding";

export function LiveViewAdminOnboardingBanner({
  onDismiss,
}: {
  onDismiss: () => void;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-[hsl(var(--brand-cyan))]/25 bg-[hsl(var(--brand-cyan))]/5 px-5 py-4">
      <div>
        <p className="text-[14px] font-medium text-foreground">Connect your first feed</p>
        <p className="mt-1 max-w-xl text-[13px] text-foreground/75">
          Your tenant has no indicators yet. As tenant admin, connect an environment connector
          under <strong className="font-medium text-foreground">My account → Connectors</strong>,
          or analysts can submit IOCs manually.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Link
          href="/profile/integrations"
          className="rounded-full border border-foreground/30 bg-foreground/[0.04] dark:bg-black/20 px-3 py-1.5 text-[13px] font-medium text-foreground"
        >
          Open connectors
        </Link>
        <button
          type="button"
          onClick={() => {
            dismissOnboardingBanner();
            onDismiss();
          }}
          className="text-[12px] text-foreground/72 hover:text-foreground/80"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
