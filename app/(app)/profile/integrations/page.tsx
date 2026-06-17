"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useStore } from "@/lib/store";
import {
  INTEGRATION_CATALOG,
  isKindAdapterWired,
  type CatalogEntry,
} from "@/lib/integration-catalog";
import type { Integration, IntegrationCategory } from "@/lib/types";
import { cn, relativeTime } from "@/lib/utils";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  CircleAlert,
  PauseCircle,
  PlusCircle,
  Sparkles,
  XCircle,
} from "lucide-react";
import { StatusPill } from "@/components/integrations/status-pill";

export default function ConnectorsHub() {
  const integrations = useStore((s) => s.integrations);
  const loadDemoDataset = useStore((s) => s.loadDemoDataset);
  const currentUser = useStore((s) => s.currentUser());

  const connectedKinds = useMemo(
    () => new Set(integrations.map((i) => i.kind)),
    [integrations]
  );

  const available = useMemo(
    () => INTEGRATION_CATALOG.filter((e) => !connectedKinds.has(e.kind)),
    [connectedKinds]
  );

  const summary = useMemo(() => {
    return {
      total: integrations.length,
      healthy: integrations.filter((i) => i.status === "healthy").length,
      degraded: integrations.filter((i) => i.status === "degraded").length,
      disconnected: integrations.filter((i) => i.status === "disconnected").length,
      paused: integrations.filter((i) => i.status === "paused").length,
    };
  }, [integrations]);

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

  const showDemoLoader = integrations.length === 0 && currentUser.role === "admin";

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[18px] font-medium tracking-tight text-[#D6D8D8]">
            Connectors
          </h2>
          <p className="mt-1 max-w-2xl text-[15px] text-[#D6D8D8]/70">
            Connect external systems to ingest threat intel and push indicators to your
            controls. Only connectors you configure appear as connected — nothing is
            pre-wired.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {integrations.length === 0 && (
            <Link
              href="/profile/integrations/setup"
              className="inline-flex items-center gap-2 rounded-full border border-[hsl(var(--brand-cyan))]/40 bg-[hsl(var(--brand-cyan))]/10 px-4 py-1.5 text-[14px] font-medium text-[hsl(var(--brand-cyan))] transition-colors hover:bg-[hsl(var(--brand-cyan))]/15"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Setup wizard
            </Link>
          )}
          <Link
            href="/profile/integrations/new"
            className="inline-flex items-center gap-2 rounded-full border border-[#D6D8D8]/30 px-4 py-1.5 text-[14px] font-medium text-[#D6D8D8] transition-colors hover:border-[#D6D8D8]/60"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            Add connector
          </Link>
        </div>
      </header>

      {integrations.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-10 text-center">
          <p className="text-[15px] font-medium text-[#D6D8D8]">No connectors connected yet</p>
          <p className="mx-auto mt-2 max-w-lg text-[14px] text-[#D6D8D8]/70">
            Start with a threat intel feed (we recommend VirusTotal) to pull your first
            indicators, or add a detection &amp; response connector to close the loop.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/profile/integrations/setup"
              className="inline-flex items-center gap-2 rounded-full border border-[#D6D8D8]/30 bg-white/[0.04] px-4 py-2 text-[14px] font-medium text-[#D6D8D8] hover:bg-white/[0.06]"
            >
              Guided setup
            </Link>
            <Link
              href="/profile/integrations/new"
              className="inline-flex items-center gap-2 rounded-full border border-white/10 px-4 py-2 text-[14px] text-[#D6D8D8]/80 hover:border-white/20"
            >
              Browse catalog
            </Link>
          </div>
          {showDemoLoader && (
            <button
              type="button"
              onClick={() => loadDemoDataset()}
              className="mt-6 text-[13px] text-[#D6D8D8]/55 underline underline-offset-2 hover:text-[#D6D8D8]/80"
            >
              Load sample dataset (demo / evaluation only)
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <SummaryTile label="Healthy" value={summary.healthy} icon={CheckCircle2} tone="emerald" />
            <SummaryTile label="Degraded" value={summary.degraded} icon={CircleAlert} tone="amber" />
            <SummaryTile label="Disconnected" value={summary.disconnected} icon={XCircle} tone="red" />
            <SummaryTile label="Paused" value={summary.paused} icon={PauseCircle} tone="muted" />
          </div>

          <CategorySection
            title="Connected · Detection & response"
            subtitle="Push indicators outbound; pull encounter telemetry back."
            integrations={byCategory.detection_response}
          />
          <CategorySection
            title="Connected · Threat intel feeds"
            subtitle="Inbound claim ingestion from configured feeds."
            integrations={byCategory.threat_intel}
          />
        </>
      )}

      <AvailableCatalogSection entries={available} />
    </div>
  );
}

function CategorySection({
  title,
  subtitle,
  integrations,
}: {
  title: string;
  subtitle: string;
  integrations: Integration[];
}) {
  if (integrations.length === 0) return null;
  return (
    <section>
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h3 className="text-[14px] font-medium text-[#D6D8D8]">{title}</h3>
          <p className="mt-0.5 text-[13px] text-[#D6D8D8]/70">{subtitle}</p>
        </div>
        <span className="text-[13px] text-[#D6D8D8]/70">
          <span className="font-mono tabular-nums text-[#D6D8D8]">{integrations.length}</span>{" "}
          connected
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

function AvailableCatalogSection({ entries }: { entries: CatalogEntry[] }) {
  const dr = entries.filter((e) => e.category === "detection_response");
  const ti = entries.filter((e) => e.category === "threat_intel");
  if (entries.length === 0) return null;

  return (
    <section className="space-y-6 border-t border-white/10 pt-8">
      <div>
        <h3 className="text-[14px] font-medium text-[#D6D8D8]">Available connectors</h3>
        <p className="mt-0.5 text-[13px] text-[#D6D8D8]/70">
          Add from the catalog. &quot;Coming soon&quot; kinds are on the roadmap — adapter not
          wired yet.
        </p>
      </div>
      {dr.length > 0 && <CatalogGrid title="Detection & response" entries={dr} />}
      {ti.length > 0 && <CatalogGrid title="Threat intel feeds" entries={ti} />}
    </section>
  );
}

function CatalogGrid({ title, entries }: { title: string; entries: CatalogEntry[] }) {
  return (
    <div>
      <h4 className="text-[13px] uppercase tracking-widest text-[#D6D8D8]/65">{title}</h4>
      <ul className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
        {entries.map((e) => {
          const wired = isKindAdapterWired(e.kind);
          return (
            <li key={e.kind}>
              <Link
                href={wired ? `/profile/integrations/new?kind=${e.kind}` : "#"}
                onClick={(ev) => {
                  if (!wired) ev.preventDefault();
                }}
                className={cn(
                  "block rounded-lg border p-3 transition-colors",
                  wired
                    ? "border-white/10 bg-card hover:border-white/20 hover:bg-white/[0.03]"
                    : "border-white/5 bg-card/40 opacity-75 cursor-default"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] font-medium text-[#D6D8D8]">{e.displayName}</span>
                  {wired ? (
                    e.recommendedFirst && (
                      <span className="rounded-full border border-[hsl(var(--brand-cyan))]/30 bg-[hsl(var(--brand-cyan))]/10 px-1.5 py-0.5 text-[10px] uppercase tracking-widest text-[hsl(var(--brand-cyan))]">
                        Recommended
                      </span>
                    )
                  ) : (
                    <span className="rounded-full border border-white/10 px-1.5 py-0.5 text-[10px] uppercase tracking-widest text-[#D6D8D8]/55">
                      Coming soon
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[12px] text-[#D6D8D8]/65">{e.vendor}</p>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ConnectorRow({ integration }: { integration: Integration }) {
  const i = integration;
  const lastActivityAt = i.lastPullAt || i.lastPushAt;
  const hasActivity = (i.pullCount24h ?? 0) > 0 || (i.pushCount24h ?? 0) > 0 || lastActivityAt;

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
            {!i.authConfigured && (
              <span className="text-[12px] text-amber-300/90">Credentials needed</span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#D6D8D8]/70">
            {hasActivity && lastActivityAt && (
              <span>Last activity {relativeTime(lastActivityAt)}</span>
            )}
            {!hasActivity && i.authConfigured && (
              <span>No sync yet — open to run your first pull</span>
            )}
            {i.errorCount24h > 0 && (
              <>
                <span className="text-[#D6D8D8]/55">·</span>
                <span className="text-amber-300">
                  <span className="font-mono tabular-nums">{i.errorCount24h}</span> error
                  {i.errorCount24h === 1 ? "" : "s"} · 24h
                </span>
              </>
            )}
          </div>
        </div>
        <div className="flex items-center gap-5 text-[13px] text-[#D6D8D8]/70">
          {i.category === "detection_response" && hasActivity && (
            <>
              <Counter icon={ArrowUp} label="push" value={i.pushCount24h} />
              <Counter icon={ArrowDown} label="pull" value={i.pullCount24h} />
            </>
          )}
          {i.category === "threat_intel" && i.pullCount24h > 0 && (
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
      <div
        className={cn(
          "mt-2 font-mono text-[22px] leading-none font-semibold tabular-nums",
          value > 0 ? cls : "text-[#D6D8D8]/70"
        )}
      >
        {value}
      </div>
    </div>
  );
}
