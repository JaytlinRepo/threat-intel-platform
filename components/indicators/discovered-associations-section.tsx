"use client";

import type { ComputedCluster } from "@/lib/clusters";
import { discoveredPeers } from "@/lib/indicator-discoveries";
import type { Indicator } from "@/lib/types";
import { EntityLink } from "@/components/shell/entity-overlay";

export function DiscoveredAssociationsSection({
  indicatorId,
  discoveries,
  indicators,
  embedded = false,
}: {
  indicatorId: string;
  discoveries: ComputedCluster[];
  indicators: Indicator[];
  /** When true, omit section chrome — parent SectionCard supplies the title. */
  embedded?: boolean;
}) {
  if (discoveries.length === 0) return null;

  return (
    <div className="space-y-3">
      {!embedded && (
        <>
          <div className="text-[12px] uppercase tracking-[0.18em] text-violet-200/80">
            Discovered associations · {discoveries.length}
          </div>
          <p className="text-[13px] text-foreground/65">
            Links surfaced from mock vendor evidence — graph paths and weak-signal fusion you would
            not see in a flat IOC list.
          </p>
        </>
      )}
      <ul className="space-y-2">
        {discoveries.map((disc) => {
          const peers = discoveredPeers(disc, indicatorId, indicators);
          return (
            <li
              key={disc.id}
              className="rounded-md border border-violet-400/20 bg-violet-400/[0.04] p-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <EntityLink
                  kind="cluster"
                  id={disc.id}
                  className="text-[14px] font-medium text-foreground hover:underline underline-offset-2"
                >
                  {disc.label}
                </EntityLink>
              </div>
              <p className="mt-1 text-[12px] text-foreground/65">{disc.bridge}</p>
              {peers.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {peers.map((p) => (
                    <EntityLink
                      key={p.id}
                      kind="indicator"
                      id={p.id}
                      className="rounded bg-foreground/[0.05] dark:bg-black/30 px-2 py-0.5 font-mono text-[11px] text-foreground/80 hover:bg-foreground/[0.08]"
                    >
                      {p.value}
                    </EntityLink>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
