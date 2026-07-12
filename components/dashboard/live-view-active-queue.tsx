"use client";

import Link from "next/link";
import { Building2, ChevronDown, Clock, EyeIcon, Inbox, ShieldAlert } from "lucide-react";
import { TriageRow } from "@/components/triage/triage-row";
import { EmptyState } from "@/components/onboarding/empty-state";
import { WorkbenchScrollTable } from "@/components/workbench/workbench-list-table";
import { EntityLink } from "@/components/shell/entity-overlay";
import {
  LiveDashboardDeltaBadge,
} from "@/components/dashboard/live-dashboard-widgets";
import {
  LIVE_RELEVANCE_FLOOR,
  formatLiveDashboardClock,
  formatLiveDashboardHours,
} from "@/lib/live-dashboard";
import type { WatchlistQueueHit } from "@/lib/watchlist-alerts";
import type { LiveRankedIndicator } from "@/components/dashboard/use-live-dashboard-queue";
import { cn } from "@/lib/utils";

export function LiveViewActiveQueue({
  lastLook,
  newSinceLastLook,
  watchlistHits,
  onAcknowledgeWatchlist,
  onOpenIndicator,
  aboveFloor,
  belowFloor,
  visible,
  showSuppressed,
  onToggleSuppressed,
  queueDelta,
  queueStats,
  activeGroups,
  showMultiPartnerFilter,
  multiPartnerOnly,
  onToggleMultiPartner,
  kevLinkedOnly,
  onToggleKevLinked,
  knownExploitedCount,
  multiPartnerMin,
  participantWorkspaceCount,
  totalIndicatorCount,
  featuredIndicatorIds,
}: {
  lastLook: Date | null;
  newSinceLastLook: number | null;
  watchlistHits: WatchlistQueueHit[];
  onAcknowledgeWatchlist: (watchlistId: string) => void;
  onOpenIndicator: (indicatorId: string) => void;
  aboveFloor: LiveRankedIndicator[];
  belowFloor: LiveRankedIndicator[];
  visible: LiveRankedIndicator[];
  showSuppressed: boolean;
  onToggleSuppressed: () => void;
  queueDelta: number;
  queueStats: { avgDwellH: number; oldestH: number };
  activeGroups: Array<{ id: string; name: string; count: number }>;
  showMultiPartnerFilter: boolean;
  multiPartnerOnly: boolean;
  onToggleMultiPartner: () => void;
  kevLinkedOnly: boolean;
  onToggleKevLinked: () => void;
  knownExploitedCount: number;
  multiPartnerMin: number;
  participantWorkspaceCount: number;
  totalIndicatorCount: number;
  /** Indicators already surfaced above (inbox + brief) — marked, not repeated. */
  featuredIndicatorIds?: Set<string>;
}) {
  return (
    <div>
      {lastLook && (
        <div className="mb-4 inline-flex items-center gap-2 rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[14px]">
          <Clock className="h-3 w-3 text-[hsl(var(--brand-cyan))]" />
          {newSinceLastLook && newSinceLastLook > 0 ? (
            <span className="text-[#D6D8D8]/85">
              <span className="font-mono tabular-nums text-[#D6D8D8]">{newSinceLastLook}</span> new
              since you last looked at{" "}
              <span className="font-mono tabular-nums">{formatLiveDashboardClock(lastLook)}</span>
            </span>
          ) : (
            <span className="text-[#D6D8D8]/70">
              No new indicators since{" "}
              <span className="font-mono tabular-nums text-[#D6D8D8]/85">
                {formatLiveDashboardClock(lastLook)}
              </span>
            </span>
          )}
        </div>
      )}

      {watchlistHits.length > 0 && (
        <div className="mb-6 rounded-xl border border-amber-300/25 bg-amber-300/[0.04] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[12px] uppercase tracking-[0.14em] text-amber-200/80">
                Watchlist matches
              </div>
              <p className="mt-1 text-[14px] text-[#D6D8D8]/80">
                {watchlistHits.length} new indicator{watchlistHits.length === 1 ? "" : "s"} from
                saved-search watchlists
              </p>
            </div>
            <Link
              href="/workbench/watchlists"
              className="text-[13px] text-[#D6D8D8]/75 hover:text-[#D6D8D8] hover:underline"
            >
              Manage watchlists
            </Link>
          </div>
          <ul className="mt-4 space-y-2">
            {watchlistHits.slice(0, 5).map((hit) => (
              <li
                key={`${hit.watchlistId}:${hit.indicator.id}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-white/10 bg-black/20 px-3 py-2"
              >
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenIndicator(hit.indicator.id)}
                    className="font-mono text-[14px] text-[#D6D8D8] hover:underline"
                  >
                    {hit.indicator.value}
                  </button>
                  <div className="mt-0.5 text-[12px] text-[#D6D8D8]/65">{hit.watchlistName}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onAcknowledgeWatchlist(hit.watchlistId)}
                  className="rounded-full border border-white/15 px-2.5 py-0.5 text-[12px] text-[#D6D8D8]/75 hover:border-white/30"
                >
                  Acknowledge
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="text-[12px] uppercase tracking-[0.14em] text-[#D6D8D8]/78">Active queue</div>
          <h2 className="mt-1 text-[20px] font-medium tracking-tight text-[#D6D8D8]">
            {aboveFloor.length} {aboveFloor.length === 1 ? "indicator" : "indicators"} above your
            relevance floor
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-[#D6D8D8]/70">
            <LiveDashboardDeltaBadge value={queueDelta} suffix="from yesterday" />
            <span className="text-[#D6D8D8]/72">·</span>
            <span>
              avg dwell{" "}
              <span className="font-mono tabular-nums text-[#D6D8D8]">
                {formatLiveDashboardHours(queueStats.avgDwellH)}
              </span>
            </span>
            <span className="text-[#D6D8D8]/72">·</span>
            <span>
              oldest{" "}
              <span className="font-mono tabular-nums text-[#D6D8D8]">
                {formatLiveDashboardHours(queueStats.oldestH)}
              </span>
            </span>
          </div>
        </div>
        <Link
          href="/workbench"
          className="inline-flex items-center gap-2 rounded-full border border-[#D6D8D8]/30 bg-transparent px-4 py-1.5 text-[14px] font-medium text-[#D6D8D8] transition-colors hover:border-[#D6D8D8]/60"
        >
          <span className="inline-block h-2 w-2 rounded-full bg-gradient-to-br from-[#C66EE0] to-[#7DD3E0]" />
          Open Workbench
        </Link>
      </div>

      {activeGroups.length > 0 && (
        <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px]">
          <span className="uppercase tracking-[0.18em] text-[#D6D8D8]/70">Active in queue</span>
          {activeGroups.map((g, idx) => (
            <span key={g.id} className="inline-flex items-center gap-2">
              {idx > 0 && <span className="text-[#D6D8D8]/72">·</span>}
              <EntityLink
                kind="threat_group"
                id={g.id}
                className="text-[#D6D8D8] hover:underline underline-offset-2"
              >
                {g.name}
              </EntityLink>
              <span className="font-mono tabular-nums text-[#D6D8D8]/70">({g.count})</span>
            </span>
          ))}
        </div>
      )}

      {showMultiPartnerFilter && (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onToggleMultiPartner}
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors",
              multiPartnerOnly
                ? "border-[hsl(var(--brand-cyan))]/40 bg-[hsl(var(--brand-cyan))]/10 text-[hsl(var(--brand-cyan))]"
                : "border-white/15 text-[#D6D8D8]/75 hover:border-white/25 hover:text-[#D6D8D8]"
            )}
          >
            <Building2 className="h-3.5 w-3.5" />
            {multiPartnerOnly
              ? `Showing ≥${multiPartnerMin} of ${participantWorkspaceCount} partners`
              : `Filter: ≥${multiPartnerMin} of ${participantWorkspaceCount} partners`}
          </button>
          <span className="text-[12px] text-[#D6D8D8]/72">
            {participantWorkspaceCount} active environment
            {participantWorkspaceCount === 1 ? "" : "s"}
          </span>
        </div>
      )}

      {knownExploitedCount > 0 && (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onToggleKevLinked}
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors",
              kevLinkedOnly
                ? "border-amber-500/40 bg-amber-500/10 text-amber-100"
                : "border-white/15 text-[#D6D8D8]/75 hover:border-white/25 hover:text-[#D6D8D8]"
            )}
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            {kevLinkedOnly
              ? "Showing KEV-linked IOCs only"
              : `Filter: KEV-linked IOCs (${knownExploitedCount})`}
          </button>
        </div>
      )}

      <WorkbenchScrollTable
        className="mt-6 max-h-[min(36rem,calc(100vh-22rem))]"
        innerClassName="p-2"
      >
        <div className="space-y-2">
          {visible.map(({ i }) => (
            <TriageRow key={i.id} indicator={i} featured={featuredIndicatorIds?.has(i.id)} />
          ))}
          {aboveFloor.length === 0 && !showSuppressed && totalIndicatorCount === 0 && (
            <EmptyState
              icon={Inbox}
              title="No indicators yet"
              description="Submit indicators manually to start triage. Environment feeds are connected by your tenant admin."
              action={{
                label: "Submit an indicator",
                href: "/profile/submit-indicator",
              }}
            />
          )}
          {aboveFloor.length === 0 && !showSuppressed && totalIndicatorCount > 0 && (
            <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.03] p-10 text-center">
              <div className="text-[15px] font-medium text-[#D6D8D8]">Nothing relevant today.</div>
              <p className="mx-auto mt-2 max-w-md text-[15px] text-[#D6D8D8]/70">
                No indicators cleared the relevance floor for this analyst. Volume is shown but
                never weighted — see Workbench for the full inventory.
              </p>
            </div>
          )}
        </div>
      </WorkbenchScrollTable>

      {belowFloor.length > 0 && (
        <button
          onClick={onToggleSuppressed}
          className="mt-4 flex w-full items-center justify-between rounded-md border border-dashed border-white/15 bg-white/[0.02] px-4 py-3 text-[14px] text-[#D6D8D8]/70 transition-colors hover:border-white/20 hover:bg-white/[0.04]"
          aria-expanded={showSuppressed}
        >
          <span className="inline-flex items-center gap-2">
            <EyeIcon className="h-3.5 w-3.5 text-[#D6D8D8]/70" />
            <span>
              <span className="font-mono tabular-nums text-[#D6D8D8]">{belowFloor.length}</span>{" "}
              {belowFloor.length === 1 ? "indicator" : "indicators"} below the relevance floor
              <span className="ml-1 text-[#D6D8D8]/78">
                (≤ {(LIVE_RELEVANCE_FLOOR * 100).toFixed(0)})
              </span>
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-[#D6D8D8]">
            {showSuppressed ? "Hide" : "Show all"}
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${showSuppressed ? "rotate-180" : ""}`}
            />
          </span>
        </button>
      )}
    </div>
  );
}
