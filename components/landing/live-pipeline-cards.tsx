// Landing ingest + disposition previews — real seeded connector pull counts and
// closed-loop disposition outcomes for the featured indicator, rendered from
// lib/landing-preview. Same data the Integrations hub and indicator Activity
// tab show; no invented figures.

import { CheckCircle2 } from "lucide-react";
import type {
  LandingDispositionRow,
  LandingIngestRow,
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

const OUTCOME_TONE: Record<string, string> = {
  blocked: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
  bypassed: "border-amber-400/30 bg-amber-400/10 text-amber-800 dark:text-amber-300",
  no_encounter: "border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 text-foreground/70",
  false_positive: "border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 text-foreground/70",
  pending: "border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 text-foreground/70",
};

export function LiveDispositionCard({ rows }: { rows: LandingDispositionRow[] }) {
  return (
    <div>
      <div className="text-xs text-foreground/70">Closed-loop control outcomes</div>
      <div className="mt-4 space-y-2.5">
        {rows.map((row, index) => (
          <div
            key={`${row.controlKind}-${index}`}
            className="rounded-lg border border-white/[0.06] bg-foreground/[0.03] px-3 py-2.5"
          >
            <div className="flex items-center gap-3">
              {row.outcome === "blocked" ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-300" />
              ) : (
                <span className="h-2 w-2 rounded-full bg-amber-500" />
              )}
              <div className="text-[15px] font-medium uppercase tracking-widest text-foreground">
                {row.controlKind.replace(/_/g, " ")}
              </div>
              <span
                className={`ml-auto rounded border px-1.5 py-0.5 text-[12px] uppercase tracking-widest ${
                  OUTCOME_TONE[row.outcome] ?? OUTCOME_TONE.pending
                }`}
              >
                {row.outcome.replace(/_/g, " ")}
              </span>
            </div>
            <div className="mt-2 flex items-center gap-2 pl-7 text-[12px] text-foreground/70">
              <span className="font-mono tabular-nums">
                {row.encounterCount} enc · {row.blockCount} blk
              </span>
              {row.bypassCause && (
                <span className="rounded border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 uppercase tracking-widest text-amber-800 dark:text-amber-300">
                  {row.bypassCause.replace(/_/g, " ")}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
