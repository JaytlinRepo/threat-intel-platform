// Landing ingest + pivot previews — real seeded connector pull counts and the
// related-indicator pivots the AI surfaces for the featured indicator, rendered
// from lib/landing-preview. Same data the Integrations hub and the indicator
// Related panel show; no invented figures.

import { ArrowUpRight } from "lucide-react";
import type {
  LandingIngestRow,
  LandingPivotPreview,
} from "@/lib/landing-preview";
import type { IntegrationCategory, IntegrationStatus } from "@/lib/types";

const CATEGORY_LABEL: Record<IntegrationCategory, string> = {
  detection_response: "Detection & response",
  threat_intel: "Threat intel",
  organizational_context: "Context",
  identity: "Identity",
  audit_destination: "Audit",
};

const STATUS_DOT: Partial<Record<IntegrationStatus, string>> = {
  healthy: "bg-emerald-400",
  degraded: "bg-amber-400",
  disconnected: "bg-red-400",
  paused: "bg-primary/40",
};

function statusDot(status: IntegrationStatus): string {
  return STATUS_DOT[status] ?? "bg-primary/40";
}

export function LiveIngestCard({ rows }: { rows: LandingIngestRow[] }) {
  return (
    <div>
      <div className="text-xs text-foreground/70">Connectors · received last 24h</div>
      <div className="mt-4 space-y-2.5">
        {rows.map((row) => (
          <div
            key={row.displayName}
            className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-foreground/[0.03] px-3 py-2.5"
          >
            <div className="flex items-center gap-3">
              <span className={`h-1.5 w-1.5 rounded-full ${statusDot(row.status)}`} />
              <div>
                <div className="text-[15px] font-medium text-foreground">{row.displayName}</div>
                <div className="text-[12px] uppercase tracking-widest text-foreground/65">
                  {CATEGORY_LABEL[row.category]}
                </div>
              </div>
            </div>
            <div className="font-mono text-[14px] text-foreground/70">
              +{row.pullCount24h.toLocaleString()}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function scoreTone(score: number): string {
  if (score >= 800) return "border-red-400/30 bg-red-400/10 text-red-700 dark:text-red-300";
  if (score >= 500)
    return "border-orange-400/30 bg-orange-400/10 text-orange-700 dark:text-orange-300";
  if (score >= 200)
    return "border-amber-400/30 bg-amber-400/10 text-amber-700 dark:text-amber-300";
  return "border-foreground/10 bg-foreground/[0.04] text-foreground/70";
}

export function LivePivotCard({ pivot }: { pivot: LandingPivotPreview }) {
  return (
    <div>
      <div className="flex items-center justify-between text-xs text-foreground/70">
        <span>Related indicators · pivot from this verdict</span>
        <span className="font-mono tabular-nums text-foreground/55">
          {pivot.totalDistinct} linked
        </span>
      </div>

      <div className="mt-3 rounded-lg border border-white/[0.06] bg-foreground/[0.03] px-3 py-2.5">
        <div className="text-[12px] uppercase tracking-widest text-foreground/55">Pivoting from</div>
        <div className="mt-0.5 font-mono text-[14px] text-foreground">{pivot.fromValue}</div>
        <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] uppercase tracking-widest">
          {pivot.threatGroup && (
            <span className="rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-primary">
              {pivot.threatGroup}
            </span>
          )}
          {pivot.campaign && (
            <span className="rounded border border-foreground/10 bg-foreground/[0.04] px-1.5 py-0.5 text-foreground/65">
              {pivot.campaign}
            </span>
          )}
        </div>
      </div>

      <div className="mt-2.5 space-y-2.5">
        {pivot.rows.map((row, index) => (
          <div
            key={`${row.indicatorValue}-${index}`}
            className="rounded-lg border border-white/[0.06] bg-foreground/[0.03] px-3 py-2.5"
          >
            <div className="flex items-center gap-3">
              <ArrowUpRight className="h-4 w-4 shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-mono text-[14px] text-foreground">
                  {row.indicatorValue}
                </div>
                <div className="text-[12px] uppercase tracking-widest text-foreground/65">
                  {row.indicatorType}
                </div>
              </div>
              <span
                className={`ml-auto shrink-0 rounded border px-1.5 py-0.5 font-mono text-[13px] tabular-nums ${scoreTone(
                  row.score
                )}`}
              >
                {row.score}
              </span>
            </div>
            {row.relations.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5 pl-7">
                {row.relations.map((relation) => (
                  <span
                    key={relation}
                    className="rounded border border-foreground/10 bg-foreground/[0.04] px-1.5 py-0.5 text-[11px] uppercase tracking-widest text-foreground/65"
                  >
                    {relation}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
