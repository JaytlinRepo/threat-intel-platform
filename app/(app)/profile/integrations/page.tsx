"use client";

// Connectors hub — central index of every external system the platform
// integrates with. Replaces the previous static list page. Organizes the
// universe into two categories the analyst-side thinks of differently:
//   - Detection & response (push + pull, bidirectional)
//   - Threat intel feeds (pull only, inbound claims)
//
// Identity and audit destination live as their own sidebar entries because
// they're singular per tenant; this hub is for the many-of-them surfaces.

import Link from "next/link";
import { useMemo } from "react";
import { useStore } from "@/lib/store";
import type { Integration, IntegrationCategory, IntegrationStatus } from "@/lib/types";
import { cn, relativeTime } from "@/lib/utils";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  CircleAlert,
  PauseCircle,
  PlusCircle,
  XCircle,
} from "lucide-react";

export default function ConnectorsHub() {
  const integrations = useStore((s) => s.integrations);

  const byCategory = useMemo(() => {
    const groups: Record<IntegrationCategory, Integration[]> = {
      detection_response: [],
      threat_intel: [],
      identity: [],
      audit_destination: [],
    };
    for (const i of integrations) groups[i.category].push(i);
    return groups;
  }, [integrations]);

  // Health summary across all configured connectors.
  const summary = useMemo(() => {
    const all = integrations;
    return {
      total: all.length,
      healthy: all.filter((i) => i.status === "healthy").length,
      degraded: all.filter((i) => i.status === "degraded").length,
      disconnected: all.filter((i) => i.status === "disconnected").length,
      paused: all.filter((i) => i.status === "paused").length,
    };
  }, [integrations]);

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[18px] font-medium tracking-tight text-[#D6D8D8]">
            Connectors
          </h2>
          <p className="mt-1 max-w-2xl text-[15px] text-[#D6D8D8]/70">
            External systems the platform pushes to or pulls from. Every connector is
            tenant-scoped, audit-logged, and credentialed from the customer's secret store.
          </p>
        </div>
        <Link
          href="/profile/integrations/new"
          className="inline-flex items-center gap-2 rounded-full border border-[#D6D8D8]/30 px-4 py-1.5 text-[14px] font-medium text-[#D6D8D8] transition-colors hover:border-[#D6D8D8]/60"
        >
          <PlusCircle className="h-3.5 w-3.5" />
          Add connector
        </Link>
      </header>

      {/* Summary strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <SummaryTile label="Healthy" value={summary.healthy} icon={CheckCircle2} tone="emerald" />
        <SummaryTile label="Degraded" value={summary.degraded} icon={CircleAlert} tone="amber" />
        <SummaryTile label="Disconnected" value={summary.disconnected} icon={XCircle} tone="red" />
        <SummaryTile label="Paused" value={summary.paused} icon={PauseCircle} tone="muted" />
      </div>

      <CategorySection
        title="Detection & response"
        subtitle="Push indicators outbound; pull encounter telemetry back. The closed-loop integrations (§2.3)."
        integrations={byCategory.detection_response}
      />

      <CategorySection
        title="Threat intel feeds"
        subtitle="Inbound claim ingestion. Each feed maps its native schema to our typed claim vocabulary."
        integrations={byCategory.threat_intel}
      />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function CategorySection({
  title,
  subtitle,
  integrations,
}: {
  title: string;
  subtitle: string;
  integrations: Integration[];
}) {
  return (
    <section>
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h3 className="text-[14px] font-medium text-[#D6D8D8]">{title}</h3>
          <p className="mt-0.5 text-[13px] text-[#D6D8D8]/70">{subtitle}</p>
        </div>
        <span className="text-[13px] text-[#D6D8D8]/70">
          <span className="font-mono tabular-nums text-[#D6D8D8]">{integrations.length}</span>{" "}
          configured
        </span>
      </div>
      <ul className="mt-4 space-y-2">
        {integrations.map((i) => (
          <li key={i.id}>
            <ConnectorRow integration={i} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ConnectorRow({ integration }: { integration: Integration }) {
  const i = integration;
  const lastActivityAt = i.lastPullAt || i.lastPushAt;
  return (
    <Link
      href={`/profile/integrations/${i.id}`}
      className="block rounded-xl border border-white/10 bg-card p-4 transition-colors hover:border-white/15 hover:bg-white/[0.03]"
    >
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[14px] font-medium text-[#D6D8D8]">{i.displayName}</span>
            <span className="text-[13px] text-[#D6D8D8]/65">{i.vendor}</span>
            <StatusPill status={i.status} />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#D6D8D8]/70">
            {lastActivityAt && <span>Last activity {relativeTime(lastActivityAt)}</span>}
            {i.errorCount24h > 0 && (
              <>
                <span className="text-[#D6D8D8]/55">·</span>
                <span className="text-amber-300">
                  <span className="font-mono tabular-nums">{i.errorCount24h}</span> error
                  {i.errorCount24h === 1 ? "" : "s"} · 24h
                </span>
              </>
            )}
            {i.quotaUsedPct !== undefined && i.quotaUsedPct > 80 && (
              <>
                <span className="text-[#D6D8D8]/55">·</span>
                <span className={i.quotaUsedPct > 90 ? "text-amber-300" : "text-[#D6D8D8]/70"}>
                  <span className="font-mono tabular-nums">{i.quotaUsedPct}%</span> of daily quota
                </span>
              </>
            )}
          </div>
        </div>
        <div className="flex items-center gap-5 text-[13px] text-[#D6D8D8]/70">
          {i.category === "detection_response" && (
            <>
              <Counter icon={ArrowUp} label="push" value={i.pushCount24h} />
              <Counter icon={ArrowDown} label="pull" value={i.pullCount24h} />
            </>
          )}
          {i.category === "threat_intel" && (
            <Counter icon={ArrowDown} label="ingested" value={i.pullCount24h} />
          )}
        </div>
      </div>
    </Link>
  );
}

function Counter({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
}) {
  return (
    <span className="inline-flex flex-col items-end gap-0.5">
      <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#D6D8D8]">
        <Icon className="h-3 w-3 text-[#D6D8D8]/70" />
        {value.toLocaleString()}
      </span>
      <span className="text-[11px] uppercase tracking-widest text-[#D6D8D8]/65">{label} · 24h</span>
    </span>
  );
}

export function StatusPill({ status }: { status: IntegrationStatus }) {
  const map: Record<IntegrationStatus, { cls: string; label: string }> = {
    healthy: { cls: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300", label: "Healthy" },
    degraded: { cls: "border-amber-400/30 bg-amber-400/10 text-amber-300", label: "Degraded" },
    disconnected: { cls: "border-red-400/30 bg-red-400/10 text-red-300", label: "Disconnected" },
    paused: { cls: "border-white/15 bg-white/[0.04] text-[#D6D8D8]/70", label: "Paused" },
    never_configured: {
      cls: "border-white/10 bg-transparent text-[#D6D8D8]/65",
      label: "Not configured",
    },
  };
  const m = map[status];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[12px] uppercase tracking-widest",
        m.cls
      )}
    >
      {m.label}
    </span>
  );
}

function SummaryTile({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  tone: "emerald" | "amber" | "red" | "muted";
}) {
  const cls =
    tone === "emerald"
      ? "text-emerald-300"
      : tone === "amber"
      ? "text-amber-300"
      : tone === "red"
      ? "text-red-300"
      : "text-[#D6D8D8]/70";
  return (
    <div className="rounded-xl border border-white/10 bg-card p-4">
      <div className="flex items-center justify-between">
        <span className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">{label}</span>
        <Icon className={cn("h-4 w-4", cls)} />
      </div>
      <div className={cn("mt-2 font-mono text-[22px] leading-none font-semibold tabular-nums", value > 0 ? cls : "text-[#D6D8D8]/70")}>
        {value}
      </div>
    </div>
  );
}
