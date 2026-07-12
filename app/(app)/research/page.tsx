"use client";

import { Suspense, useState } from "react";
import { useRouter } from "next/navigation";
import { CornerDownLeft, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  APP_AREA_SHELL,
  APP_PAGE_TITLE,
  DASHBOARD_EYEBROW,
} from "@/components/dashboard/dashboard-typography";
import { Input } from "@/components/ui/input";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import {
  EnterpriseLookupProvider,
  useEnterpriseLookup,
} from "@/components/research/enterprise-lookup-provider";
import { EnterpriseLookupWorkspace } from "@/components/research/enterprise-lookup-workspace";
import { AgentEnterpriseLookupResearchBridge } from "@/components/agent/agent-enterprise-lookup-research-bridge";
import { enterpriseLookupHref } from "@/lib/enterprise-lookup/paths";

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
    <div className={APP_AREA_SHELL}>
      <header className="space-y-1.5">
        <div className={DASHBOARD_EYEBROW}>
          <span>Lookup</span>
        </div>
        <div className="flex items-center gap-2">
          <h1 className={APP_PAGE_TITLE}>Personal research lookup</h1>
          <TooltipInfo>
            Personal research only — enrich an IOC with your tenant vendors. Results are not added
            to inventory.
          </TooltipInfo>
        </div>
      </header>

      <div className="rounded-2xl border border-white/15 bg-card p-3 shadow-sm ring-1 ring-white/[0.04]">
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
            placeholder="Paste an IP, domain, hash, URL, or email…"
            className="h-14 min-w-0 flex-1 border-0 bg-transparent pl-4 pr-2 text-[15px] focus-visible:ring-0 focus-visible:ring-offset-0"
            disabled={lookup.busy}
          />
          {draft && (
            <div className="flex shrink-0 items-center gap-1.5 pr-1">
              <button
                type="button"
                onClick={() => setDraft("")}
                className="rounded-full p-1 text-[#D6D8D8]/65 hover:text-[#D6D8D8]"
                aria-label="Clear"
              >
                <X className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={lookup.busy}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D6D8D8]/30 bg-white/[0.04] px-3 py-1 text-[13px] text-[#D6D8D8] hover:border-[#D6D8D8]/60 disabled:opacity-60"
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
    <p className="rounded-lg border border-white/10 bg-white/[0.02] px-4 py-8 text-center text-[14px] text-[#D6D8D8]/60">
      Loading lookup…
    </p>
  );
}

export default function ResearchLookupPage() {
  return (
    <Suspense fallback={<LookupFallback />}>
      <EnterpriseLookupProvider>
        <AgentEnterpriseLookupResearchBridge />
        <ResearchLookupChrome>
          <EnterpriseLookupWorkspace />
        </ResearchLookupChrome>
      </EnterpriseLookupProvider>
    </Suspense>
  );
}
