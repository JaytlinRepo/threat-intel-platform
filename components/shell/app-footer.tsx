"use client";

// Platform footer — terminates every authenticated surface and signals liveness.
// Originally lived only on the Live dashboard tab; now shared via app layout.

import { useEffect, useState } from "react";
import { LegalFooterLinks } from "@/components/legal/legal-document";

function formatClock(d: Date): string {
  const hh = d.getHours().toString().padStart(2, "0");
  const mm = d.getMinutes().toString().padStart(2, "0");
  return `${hh}:${mm}`;
}

export function AppFooter() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
  }, []);

  // Mock-only signals; in production these come from the platform health service.
  const connectorsHealthy = 6;
  const connectorsTotal = 6;
  const streamLagSeconds = 0.4;

  return (
    <footer className="mt-16 border-t border-white/[0.06] pt-5">
      <div className="flex w-full flex-wrap items-center justify-between gap-3 text-[13px] text-[#D6D8D8]/70">
        <div className="inline-flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="relative inline-flex h-1.5 w-1.5">
              <span className="absolute inset-0 rounded-full bg-emerald-400" />
              <span className="absolute inset-0 rounded-full bg-emerald-400 animate-ping opacity-40" />
            </span>
            <span>Live</span>
          </span>
          <span className="text-[#D6D8D8]/55">·</span>
          <span>
            Last refreshed{" "}
            <span className="font-mono tabular-nums text-[#D6D8D8]/80">
              {now ? formatClock(now) : "—"}
            </span>
          </span>
          <span className="text-[#D6D8D8]/55">·</span>
          <span>
            <span className="font-mono tabular-nums text-[#D6D8D8]/80">
              {connectorsHealthy}/{connectorsTotal}
            </span>{" "}
            connectors healthy
          </span>
          <span className="text-[#D6D8D8]/55">·</span>
          <span>
            stream lag{" "}
            <span className="font-mono tabular-nums text-[#D6D8D8]/80">
              {streamLagSeconds < 1 ? `<1s` : `${streamLagSeconds.toFixed(1)}s`}
            </span>
          </span>
        </div>
        <div className="flex flex-col items-end gap-2 text-[12px] text-[#D6D8D8]/65">
          <div>Model v0.1.0 · Tenant Acme Financial — Production</div>
          <LegalFooterLinks className="justify-end" />
        </div>
      </div>
    </footer>
  );
}
