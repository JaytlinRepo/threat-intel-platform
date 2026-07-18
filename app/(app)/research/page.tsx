"use client";

import { Suspense, useState } from "react";
import { useRouter } from "next/navigation";
import { CornerDownLeft, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import {
  EnterpriseLookupProvider,
  useEnterpriseLookup,
} from "@/components/research/enterprise-lookup-provider";
import { EnterpriseLookupWorkspace } from "@/components/research/enterprise-lookup-workspace";
import { AgentEnterpriseLookupResearchBridge } from "@/components/agent/agent-enterprise-lookup-research-bridge";
import { enterpriseLookupHref } from "@/lib/enterprise-lookup/paths";
import { BRAND_PANEL_CLASS } from "@/components/design-system/brand-surface";

function ResearchLookupChrome({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const lookup = useEnterpriseLookup();
  const [draft, setDraft] = useState("");

  function submit() {
    const q = draft.trim();
    if (!q) return;
    router.push(enterpriseLookupHref(q));
    setDraft("");
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 px-4 py-6 md:px-6">
      <header className="space-y-1.5">
        <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/55">
          Lookup
        </div>
        <div className="flex items-center gap-2">
          <h1 className="text-[24px] font-medium tracking-tight text-foreground md:text-[28px]">
            Personal research
          </h1>
          <TooltipInfo>
            Enrich an IOC with your tenant vendors. Results stay in your history and are never
            added to inventory from this surface — freemium Lookup is a separate product.
          </TooltipInfo>
        </div>
      </header>

      <div className={cn(BRAND_PANEL_CLASS, "p-2.5")}>
        <div className="flex items-center gap-2">
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submit();
              }
              if (e.key === "Escape") {
                e.preventDefault();
                setDraft("");
              }
            }}
            placeholder="Paste an IP, domain, hash, or URL…"
            className="h-12 min-w-0 flex-1 border-0 bg-transparent pl-3 pr-2 text-[15px] focus-visible:ring-0 focus-visible:ring-offset-0"
            disabled={lookup.busy}
            aria-label="Look up indicator"
          />
          {draft && (
            <div className="flex shrink-0 items-center gap-1.5 pr-1">
              <button
                type="button"
                onClick={() => setDraft("")}
                className="rounded-full p-1 text-foreground/65 hover:text-foreground"
                aria-label="Clear"
              >
                <X className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={lookup.busy}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border border-foreground/30 bg-foreground/[0.04] dark:bg-black/20 px-3 py-1 text-[13px] text-foreground",
                  "hover:border-foreground/60 disabled:opacity-60"
                )}
              >
                Look up
                <CornerDownLeft className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="min-w-0">{children}</div>
    </div>
  );
}

function LookupFallback() {
  return (
    <p className="rounded-lg border border-foreground/10 bg-foreground/[0.02] px-4 py-8 text-center text-[14px] text-foreground/60">
      Loading lookup…
    </p>
  );
}

export default function ResearchLookupPage() {
  return (
    <EnterpriseLookupProvider>
      <AgentEnterpriseLookupResearchBridge />
      <ResearchLookupChrome>
        <Suspense fallback={<LookupFallback />}>
          <EnterpriseLookupWorkspace />
        </Suspense>
      </ResearchLookupChrome>
    </EnterpriseLookupProvider>
  );
}
