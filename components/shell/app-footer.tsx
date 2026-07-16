"use client";

// Platform footer — operational signals on dashboards; quiet elsewhere.

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { LegalFooterLinks } from "@/components/legal/legal-document";

function formatClock(d: Date): string {
  const hh = d.getHours().toString().padStart(2, "0");
  const mm = d.getMinutes().toString().padStart(2, "0");
  return `${hh}:${mm}`;
}

export function AppFooter() {
  const pathname = usePathname();
  const showOps = pathname.startsWith("/dashboards");
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
  }, []);

  // Mock-only signals; in production these come from the platform health service.
  const connectorsHealthy = 6;
  const connectorsTotal = 6;

  return (
    <footer className="mt-16 border-t border-foreground/10 pt-5">
      <div className="flex w-full flex-wrap items-center justify-between gap-3 text-[13px] text-foreground/70">
        {showOps ? (
          <div className="inline-flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="relative inline-flex h-1.5 w-1.5">
                <span className="absolute inset-0 rounded-full bg-emerald-400" />
                <span className="absolute inset-0 rounded-full bg-emerald-400 animate-ping opacity-40" />
              </span>
              <span>Live</span>
            </span>
            <span className="text-foreground/55">·</span>
            <span>
              Refreshed{" "}
              <span className="font-mono tabular-nums text-foreground/80">
                {now ? formatClock(now) : "—"}
              </span>
            </span>
            <span className="text-foreground/55">·</span>
            <span>
              <span className="font-mono tabular-nums text-foreground/80">
                {connectorsHealthy}/{connectorsTotal}
              </span>{" "}
              connectors
            </span>
          </div>
        ) : (
          <LegalFooterLinks />
        )}
        <div className="flex flex-col items-end gap-2 text-[12px] text-foreground/65">
          {showOps && <LegalFooterLinks className="justify-end" />}
          {!showOps && now && (
            <span className="font-mono tabular-nums text-foreground/65">{formatClock(now)}</span>
          )}
        </div>
      </div>
    </footer>
  );
}
