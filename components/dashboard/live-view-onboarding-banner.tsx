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
        <p className="text-[14px] font-medium text-[#D6D8D8]">Connect your first feed</p>
        <p className="mt-1 max-w-xl text-[13px] text-[#D6D8D8]/75">
          Your tenant has no indicators yet. As tenant admin, connect an environment connector
          under <strong className="font-medium text-[#D6D8D8]">My account → Connectors</strong>,
          or analysts can submit IOCs manually.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Link
          href="/profile/integrations"
          className="rounded-full border border-[#D6D8D8]/30 bg-white/[0.04] px-3 py-1.5 text-[13px] font-medium text-[#D6D8D8]"
        >
          Open connectors
        </Link>
        <button
          type="button"
          onClick={() => {
            dismissOnboardingBanner();
            onDismiss();
          }}
          className="text-[12px] text-[#D6D8D8]/72 hover:text-[#D6D8D8]/80"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
