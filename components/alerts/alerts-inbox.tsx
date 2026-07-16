"use client";

import { useMemo, useState } from "react";
import { Check, ChevronRight } from "lucide-react";
import { useStore } from "@/lib/store";
import {
  type AlertSeverity,
  type IntelligenceAlert,
} from "@/lib/alerts/intelligence-alert";
import { deriveActNowAlerts, type RankedForAlert } from "@/lib/alerts/alert-adapter";
import type { ThreatGroup, TenantAsset } from "@/lib/types";
import { buildProposalFromAlert } from "@/lib/recommendation-to-proposal";
import {
  resolveDelegation,
  describeProposedAction,
  DEFAULT_DELEGATION_POLICY,
} from "@/lib/supervised-autonomy";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { cn } from "@/lib/utils";

const SEVERITY_STYLE: Record<AlertSeverity, { dot: string; text: string; label: string }> = {
  critical: { dot: "bg-red-500", text: "text-red-700 dark:text-red-300", label: "Critical" },
  high: { dot: "bg-amber-500", text: "text-amber-800 dark:text-amber-300", label: "High" },
  medium: { dot: "bg-sky-500", text: "text-sky-300", label: "Medium" },
};

const KIND_LABEL: Record<IntelligenceAlert["kind"], string> = {
  escalate: "Escalate",
  net_new: "Net-new",
  watch: "Watch",
};

export function AlertsInbox({
  ranked,
  threatGroups,
  tenantAssets,
  onOpenIndicator,
}: {
  ranked: RankedForAlert[];
  threatGroups: ThreatGroup[];
  tenantAssets: TenantAsset[];
  onOpenIndicator?: (indicatorId: string) => void;
}) {
  const acknowledgedIds = useStore((s) => s.acknowledgedAlertIds);
  const acknowledge = useStore((s) => s.acknowledgeIntelligenceAlert);
  const [expanded, setExpanded] = useState(false);

  const alerts = useMemo(
    () => deriveActNowAlerts(ranked, { threatGroups, tenantAssets }),
    [ranked, threatGroups, tenantAssets]
  );

  const visible = alerts.filter((a) => !acknowledgedIds.includes(a.id));
  if (visible.length === 0) return null;

  // Progressive disclosure — keep the first look calm. Show the top few and
  // tuck the rest behind a toggle so the inbox never becomes a wall of cards.
  const COLLAPSED_COUNT = 3;
  const shown = expanded ? visible : visible.slice(0, COLLAPSED_COUNT);
  const overflow = visible.length - COLLAPSED_COUNT;

  return (
    <section className="rounded-xl border border-foreground/10 bg-foreground/[0.03] p-4">
      <div className="flex items-center gap-2">
        <h2 className="text-[15px] font-medium text-foreground">Needs your attention</h2>
        <TooltipInfo>
          We alert on our decision — you decide the action.
        </TooltipInfo>
        <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[11px] font-semibold text-red-700 dark:text-red-300">
          {visible.length}
        </span>
      </div>

      <ul className="mt-3 space-y-1.5">
        {shown.map((alert) => {
          const style = SEVERITY_STYLE[alert.severity];
          // Supervised autonomy: say plainly what the next move is and what it
          // would do, before anyone runs it. The safety spine keeps consequential
          // moves (a firewall block) as approvals — nothing auto-fires from here.
          const proposal = buildProposalFromAlert(alert);
          const nextMove = proposal
            ? describeProposedAction({
                proposal,
                decision: resolveDelegation({ proposal, policy: DEFAULT_DELEGATION_POLICY }),
                targetLabel: alert.indicatorValue,
              })
            : null;
          return (
            <li
              key={alert.id}
              className="rounded-lg border border-foreground/12 bg-foreground/[0.02] px-3 py-2.5 transition-colors hover:border-foreground/20"
            >
              <div className="flex items-start gap-2.5">
                <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", style.dot)} aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn("text-[10px] font-semibold uppercase tracking-wide", style.text)}>
                      {style.label}
                    </span>
                    <span className="rounded bg-foreground/[0.06] dark:bg-black/40 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-foreground/55">
                      {KIND_LABEL[alert.kind]}
                    </span>
                    <span className="text-[10px] tabular-nums text-foreground/40">
                      relevance {alert.relevance}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenIndicator?.(alert.indicatorId)}
                    className="mt-1 flex items-center gap-1 text-left text-[14px] font-medium text-foreground hover:underline"
                  >
                    <span className="min-w-0 break-words [overflow-wrap:anywhere]">{alert.headline}</span>
                    {onOpenIndicator && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-foreground/40" />}
                  </button>
                  <ul className="mt-1 space-y-0.5">
                    {alert.reasons.slice(0, 2).map((reason) => (
                      <li key={reason} className="text-[12px] leading-snug text-foreground/65">
                        · {reason}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="rounded-md border border-foreground/12 bg-foreground/[0.03] px-2 py-0.5 text-[11px] text-foreground/85">
                      Recommended: {alert.recommendedAction}
                      {alert.recommendationConfidence != null &&
                        ` · ${Math.round(alert.recommendationConfidence * 100)}%`}
                    </span>
                  </div>
                  {nextMove && (
                    <p className="mt-1.5 text-[12px] leading-snug text-foreground/55">
                      <span className="text-foreground/80">{nextMove.action}</span>
                      <span className="text-foreground/45"> · {nextMove.statusLabel}</span>
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => acknowledge(alert.id)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-foreground/10 px-2 py-1 text-[11px] text-foreground/70 transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
                >
                  <Check className="h-3 w-3" />
                  Ack
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {overflow > 0 && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-2 text-[12px] font-medium text-foreground/55 transition-colors hover:text-foreground/85"
        >
          {expanded ? "Show less" : `Show ${overflow} more`}
        </button>
      )}
    </section>
  );
}
