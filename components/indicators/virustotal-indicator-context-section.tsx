"use client";

import Link from "next/link";
import { EntityLink } from "@/components/shell/entity-overlay";
import { isInterestingDnsPivot } from "@/lib/dns-pivot-signal";
import type { VirusTotalIndicatorContext } from "@/lib/enrichment/virustotal-display";
import { relativeTime } from "@/lib/utils";
import { Globe2, Network } from "lucide-react";

export function VirusTotalIndicatorContextSection({
  context,
  variant = "default",
}: {
  context: VirusTotalIndicatorContext;
  variant?: "default" | "compact";
}) {
  if (!context.metadataSummary && context.peers.length === 0) return null;

  return (
    <div className="space-y-4">
      {context.metadataSummary && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-[11px] uppercase tracking-widest text-foreground/55">
            <Globe2 className="h-3.5 w-3.5" />
            Network & community
          </div>
          <p className="text-[13px] leading-relaxed text-foreground/85">{context.metadataSummary}</p>
        </div>
      )}

      {context.peers.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-[11px] uppercase tracking-widest text-foreground/55">
            <Network className="h-3.5 w-3.5" />
            Associated from VirusTotal · {context.peers.length}
          </div>
          <p className="text-[12px] text-foreground/60">
            DNS resolutions and passive pivots returned by VirusTotal — not yet in your inventory
            unless linked below.
          </p>
          <ul className={variant === "compact" ? "space-y-1.5" : "space-y-2"}>
            {context.peers.map((peer) => (
              <li
                key={`${peer.type}:${peer.value}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-foreground/10 px-3 py-2"
              >
                <div className="min-w-0">
                  {peer.inventoryId ? (
                    <EntityLink
                      kind="indicator"
                      id={peer.inventoryId}
                      className="font-mono text-[13px] text-foreground hover:underline underline-offset-2"
                    >
                      {peer.value}
                    </EntityLink>
                  ) : (
                    <span className="font-mono text-[13px] text-foreground/90">{peer.value}</span>
                  )}
                  <div className="mt-0.5 text-[11px] uppercase tracking-widest text-foreground/65">
                    {peer.type}
                    {isInterestingDnsPivot(peer.value) && " · dynamic DNS pivot"}
                    {!peer.inInventory && " · not in inventory"}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {peer.observedAt && (
                    <span className="text-[11px] text-foreground/65">
                      {relativeTime(peer.observedAt)}
                    </span>
                  )}
                  {!peer.inInventory && (
                    <Link
                      href={`/profile/submit-indicator?type=${peer.type}&value=${encodeURIComponent(peer.value)}`}
                      className="text-[11px] text-sky-300/90 hover:text-sky-200 hover:underline underline-offset-2"
                    >
                      Submit
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
