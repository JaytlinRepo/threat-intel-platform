"use client";

import { Mail } from "lucide-react";
import { BRAND_NAME, brandSupportEmail } from "@/lib/brand";
import { TooltipInfo } from "@/components/ui/tooltip-info";

export default function ProfileSupportPage() {
  const supportEmail = brandSupportEmail();
  const mailto = `mailto:${supportEmail}?subject=${encodeURIComponent(`${BRAND_NAME} support request`)}`;

  return (
    <div className="space-y-6">
      <header>
        <div className="flex items-center gap-2">
          <h2 className="text-[18px] font-medium tracking-tight text-foreground">Support</h2>
          <TooltipInfo>
            Reach the {BRAND_NAME} team by email for account, connectors, enrichment, or platform
            questions.
          </TooltipInfo>
        </div>
      </header>

      <section className="rounded-xl border border-foreground/10 bg-card p-6">
        <div className="flex items-start gap-3">
          <Mail className="mt-0.5 h-5 w-5 shrink-0 text-foreground/70" />
          <div className="min-w-0 space-y-3">
            <div>
              <h3 className="text-[15px] font-medium text-foreground">Email support</h3>
              <p className="mt-1.5 max-w-xl text-[14px] leading-relaxed text-foreground/70">
                For help with your account, connectors, enrichment, or platform behavior, email us.
                We respond by email — no ticket portal required.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <a
                href={mailto}
                className="inline-flex items-center rounded-md border border-foreground/30 px-3.5 py-2 text-[14px] font-medium text-foreground transition-colors hover:border-foreground/60 hover:bg-foreground/[0.04]"
              >
                Contact support
              </a>
              <a
                href={mailto}
                className="font-mono text-[13px] text-foreground/70 underline-offset-2 hover:text-foreground hover:underline"
              >
                {supportEmail}
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
