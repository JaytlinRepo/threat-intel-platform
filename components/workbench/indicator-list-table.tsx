"use client";

import { useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { ScoreChip } from "@/components/design-system";
import { DecisionBadge } from "@/components/decision/decision-badge";
import { computeIndicatorVerdict, verdictChipPropsForIndicator } from "@/lib/indicator-verdict";
import { buildIndicatorDecisionRecord } from "@/lib/indicator-decision-record";
import { indicatorSourceLabel } from "@/lib/indicator-source-label";
import {
  INDICATOR_LIST_COLUMN_LABELS,
  type IndicatorListColumnId,
} from "@/lib/indicator-list-columns";
import { countryFlagEmoji, indicatorCountryFromEvidence } from "@/lib/indicator-traits";
import { indexEvidenceByIndicatorId } from "@/lib/evidence-index";
import { relativeTime } from "@/lib/utils";
import { ENVIRONMENT_SEEN_TOOLTIP } from "@/lib/environment-seen-display";
import type { IndicatorEnvironmentSeen } from "@/lib/indicator-observations";
import type { Evidence, Indicator, Source, TenantAsset, ThreatGroup, Verdict } from "@/lib/types";

export interface IndicatorListTableProps {
  rows: Indicator[];
  visibleColumns: IndicatorListColumnId[];
  evidence: Evidence[];
  sourcesById: Record<string, Source>;
  threatGroupsById: Map<string, ThreatGroup>;
  tenantAssets: TenantAsset[];
  environmentSeenById: Map<string, IndicatorEnvironmentSeen>;
  onOpenIndicator: (id: string) => void;
}

function headerClass(id: IndicatorListColumnId): string {
  const base =
    "sticky top-0 z-10 border-b border-foreground/10 bg-card/95 px-2.5 py-2 text-[11px] font-medium uppercase tracking-[0.14em] text-foreground/55 backdrop-blur-sm whitespace-nowrap";
  if (id === "value") return `${base} w-full pl-3`;
  if (id === "score" || id === "decision") return `${base} pr-3 text-right`;
  return base;
}

function cellClass(id: IndicatorListColumnId): string {
  const base = "px-2.5 py-2.5 align-middle";
  if (id === "value") return `${base} max-w-0 pl-3`;
  if (id === "score" || id === "decision") return `${base} whitespace-nowrap pr-3 text-right`;
  if (
    id === "type" ||
    id === "country" ||
    id === "observed" ||
    id === "env_last_seen" ||
    id === "internal" ||
    id === "evidence"
  ) {
    return `${base} whitespace-nowrap`;
  }
  return `${base} whitespace-nowrap`;
}

function renderCell(
  id: IndicatorListColumnId,
  indicator: Indicator,
  ctx: {
    evidence: Evidence[];
    verdict: Verdict;
    sourcesById: Record<string, Source>;
    tenantAssets: TenantAsset[];
    threatGroupsById: Map<string, ThreatGroup>;
    environmentSeenById: Map<string, IndicatorEnvironmentSeen>;
    onOpenIndicator: (id: string) => void;
  }
) {
  const ev = ctx.evidence;

  switch (id) {
    case "value":
      return (
        <button
          type="button"
          onClick={() => ctx.onOpenIndicator(indicator.id)}
          className="block w-full truncate text-left font-mono text-[13px] font-medium text-foreground hover:underline underline-offset-2"
          title={indicator.value}
        >
          {indicator.value}
        </button>
      );
    case "type":
      return (
        <Badge variant="outline" className="shrink-0 px-1.5 py-0 text-[11px] uppercase tracking-widest">
          {indicator.type}
        </Badge>
      );
    case "country": {
      const country = indicatorCountryFromEvidence(indicator, ev);
      if (!country) {
        return <span className="text-foreground/50">—</span>;
      }
      return (
        <span className="inline-flex max-w-[10rem] items-center gap-1 text-[13px] text-foreground/75">
          {country.countryCode && (
            <span className="text-[13px] leading-none" aria-hidden>
              {countryFlagEmoji(country.countryCode)}
            </span>
          )}
          <span className="truncate">{country.label}</span>
        </span>
      );
    }
    case "source": {
      const label = indicatorSourceLabel(indicator.id, ev, ctx.sourcesById);
      return (
        <span className="block max-w-[12rem] truncate text-[13px] text-foreground/75" title={label}>
          {label}
        </span>
      );
    }
    case "activity":
      return (
        <span className="text-[13px] capitalize text-foreground/75">
          {indicator.activityClass.replace(/_/g, " ")}
        </span>
      );
    case "evidence":
      return (
        <span className="font-mono text-[13px] tabular-nums text-foreground/75">{ev.length}</span>
      );
    case "observed":
      return (
        <span className="text-[13px] text-foreground/70">{relativeTime(indicator.createdAt)}</span>
      );
    case "env_last_seen": {
      const seen = ctx.environmentSeenById.get(indicator.id);
      if (!seen?.inEnvironment) {
        return <span className="text-foreground/50">—</span>;
      }
      const label = seen.lastSeenAt
        ? relativeTime(seen.lastSeenAt)
        : seen.firstSeenAt
          ? relativeTime(seen.firstSeenAt)
          : "Observed";
      const title =
        seen.firstSeenAt && seen.lastSeenAt
          ? `${ENVIRONMENT_SEEN_TOOLTIP} First: ${seen.firstSeenAt}. Last: ${seen.lastSeenAt}.`
          : ENVIRONMENT_SEEN_TOOLTIP;
      return (
        <span className="text-[13px] text-foreground/75" title={title}>
          {label}
        </span>
      );
    }
    case "internal":
      return (
        <span className="text-[13px] text-foreground/75">
          {indicator.internalObservation ? "Yes" : "No"}
        </span>
      );
    case "threat_groups": {
      const names = indicator.threatGroupIds
        .map((gid) => ctx.threatGroupsById.get(gid)?.canonicalName ?? gid)
        .join(", ");
      return (
        <span
          className="block max-w-[12rem] truncate text-[13px] text-foreground/75"
          title={names || undefined}
        >
          {names || "—"}
        </span>
      );
    }
    case "tags": {
      const tags = indicator.tags.join(", ");
      return (
        <span
          className="block max-w-[12rem] truncate text-[13px] text-foreground/75"
          title={tags || undefined}
        >
          {tags || "—"}
        </span>
      );
    }
    case "decision": {
      const record = buildIndicatorDecisionRecord({
        indicator,
        evidence: ev,
        sources: ctx.sourcesById,
        tenantAssets: ctx.tenantAssets,
      });
      return (
        <span className="inline-flex shrink-0" title={record.headline}>
          <DecisionBadge
            action={record.recommendation.action}
            confidencePct={record.recommendation.confidencePct}
            variant="text"
          />
        </span>
      );
    }
    case "score":
      return (
        <button
          type="button"
          onClick={() => ctx.onOpenIndicator(indicator.id)}
          className="inline-flex shrink-0"
        >
          <ScoreChip {...verdictChipPropsForIndicator(indicator, ctx.verdict, ev)} variant="compact" />
        </button>
      );
    default:
      return null;
  }
}

export function IndicatorListTable({
  rows,
  visibleColumns,
  evidence,
  sourcesById,
  threatGroupsById,
  tenantAssets,
  environmentSeenById,
  onOpenIndicator,
}: IndicatorListTableProps) {
  const evidenceByIndicatorId = useMemo(
    () => indexEvidenceByIndicatorId(evidence),
    [evidence]
  );

  return (
    <table className="w-full text-left text-[13px]">
      <thead>
        <tr>
          {visibleColumns.map((id) => (
            <th key={id} className={headerClass(id)}>
              {INDICATOR_LIST_COLUMN_LABELS[id]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((indicator) => {
          const ev = evidenceByIndicatorId.get(indicator.id) ?? [];
          const verdict = computeIndicatorVerdict(indicator, ev, sourcesById);
          const ctx = {
            evidence: ev,
            verdict,
            sourcesById,
            tenantAssets,
            threatGroupsById,
            environmentSeenById,
            onOpenIndicator,
          };

          return (
            <tr
              key={indicator.id}
              className="border-b border-foreground/[0.06] bg-card transition-colors hover:bg-[hsl(var(--brand-cyan)/0.07)] hover:shadow-[inset_2px_0_0_hsl(var(--brand-cyan))]"
            >
              {visibleColumns.map((id) => (
                <td key={id} className={cellClass(id)}>
                  {renderCell(id, indicator, ctx)}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
