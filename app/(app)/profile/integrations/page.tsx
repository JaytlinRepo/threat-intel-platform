"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useStore } from "@/lib/store";
import {
  customerConnectorCatalogEntries,
  isCustomerConnectorKind,
  connectorLightsUpAlerting,
  type CatalogEntry,
} from "@/lib/integration-catalog";
import type { Integration, IntegrationCategory } from "@/lib/types";
import {
  ArrowDown,
  ArrowUp,
  PlusCircle,
} from "lucide-react";
import { customerOutcomeLine } from "@/lib/integrations/connection-state";
import { adminLastSyncLine, PROFILE_ADMIN_INTEGRATIONS_MESSAGE } from "@/lib/integrations/admin-sync-summary";
import { ProfileAdminGate } from "@/components/profile/profile-detail-shared";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { BRAND_NAME } from "@/lib/brand";

export default function ConnectorsHub() {
  const integrations = useStore((s) => s.integrations);
  const loadDemoDataset = useStore((s) => s.loadDemoDataset);
  const currentUser = useStore((s) => s.currentUser());

  const connectedKinds = useMemo(
    () => new Set(integrations.map((i) => i.kind)),
    [integrations]
  );

  const available = useMemo(
    () => customerConnectorCatalogEntries().filter((e) => !connectedKinds.has(e.kind)),
    [connectedKinds]
  );

  const visibleIntegrations = useMemo(
    () => integrations.filter((i) => isCustomerConnectorKind(i.kind)),
    [integrations]
  );

  const connectedCount = visibleIntegrations.filter((i) => i.authConfigured).length;

  const byCategory = useMemo(() => {
    const groups: Record<IntegrationCategory, Integration[]> = {
      detection_response: [],
      threat_intel: [],
      organizational_context: [],
      identity: [],
      audit_destination: [],
    };
    for (const i of visibleIntegrations) groups[i.category].push(i);
    return groups;
  }, [visibleIntegrations]);

  const showDemoLoader = visibleIntegrations.length === 0 && currentUser.role === "admin";

  return (
    <ProfileAdminGate message={PROFILE_ADMIN_INTEGRATIONS_MESSAGE}>
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-2">
          <h2 className="text-[18px] font-medium tracking-tight text-foreground">
            Environment connectors
          </h2>
          <TooltipInfo>
            Connect your SIEM or EDR once — {BRAND_NAME} handles syncing and monitoring. Vendor
            enrichment is included separately; no API keys needed.
          </TooltipInfo>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {visibleIntegrations.length === 0 && (
            <Link
              href="/profile/integrations/setup"
              className="inline-flex items-center gap-2 rounded-full border border-[hsl(var(--brand-cyan))]/40 bg-[hsl(var(--brand-cyan))]/10 px-4 py-1.5 text-[14px] font-medium text-[hsl(var(--brand-cyan))] transition-colors hover:bg-[hsl(var(--brand-cyan))]/15"
            >
              Setup wizard
            </Link>
          )}
          <Link
            href="/profile/integrations/new"
            className="inline-flex items-center gap-2 rounded-full border border-foreground/30 px-4 py-1.5 text-[14px] font-medium text-foreground transition-colors hover:border-foreground/60"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            Add connector
          </Link>
        </div>
      </header>

      {visibleIntegrations.length === 0 ? (
        <div className="rounded-xl border border-dashed border-foreground/15 bg-foreground/[0.02] px-6 py-10 text-center">
          <p className="text-[15px] font-medium text-foreground">No environment connectors yet</p>
          <p className="mx-auto mt-2 max-w-lg text-[14px] text-foreground/70">
            Optional: connect Splunk ES, Microsoft Defender, or CrowdStrike to index detections
            and block telemetry from your environment. Indicators still enrich automatically without
            connectors.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/profile/integrations/setup"
              className="inline-flex items-center gap-2 rounded-full border border-foreground/30 bg-foreground/[0.04] dark:bg-black/20 px-4 py-2 text-[14px] font-medium text-foreground hover:bg-foreground/[0.06]"
            >
              Guided setup
            </Link>
            <Link
              href="/profile/integrations/new"
              className="inline-flex items-center gap-2 rounded-full border border-foreground/10 px-4 py-2 text-[14px] text-foreground/80 hover:border-foreground/20"
            >
              Browse catalog
            </Link>
          </div>
          {showDemoLoader && (
            <button
              type="button"
              onClick={() => loadDemoDataset()}
              className="mt-6 text-[13px] text-foreground/55 underline underline-offset-2 hover:text-foreground/80"
            >
              Load sample dataset (demo / evaluation only)
            </button>
          )}
        </div>
      ) : (
        <>
          <p className="text-[14px] text-foreground/80">
            <span className="font-mono tabular-nums text-foreground">{connectedCount}</span> of{" "}
            <span className="font-mono tabular-nums text-foreground">{visibleIntegrations.length}</span>{" "}
            connectors connected. {BRAND_NAME} monitors health and will reach out if anything needs
            attention.
          </p>

          <CategorySection
            title="Your environment connectors"
            subtitle="Indicators and telemetry flow automatically once connected."
            integrations={[
              ...byCategory.detection_response,
              ...byCategory.organizational_context,
            ]}
          />
        </>
      )}

      <AvailableCatalogSection entries={available} />
    </div>
    </ProfileAdminGate>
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
        <div className="flex items-center gap-2">
          <h3 className="text-[14px] font-medium text-foreground">{title}</h3>
          <TooltipInfo>{subtitle}</TooltipInfo>
        </div>
        <span className="text-[13px] text-foreground/70">
          <span className="font-mono tabular-nums text-foreground">{integrations.length}</span>{" "}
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
  if (entries.length === 0) return null;

  // Capability buckets: what each source LIGHTS UP, not just its vendor category.
  const detectAndAlert = entries.filter((e) => connectorLightsUpAlerting(e.kind));
  const businessContext = entries.filter((e) => !connectorLightsUpAlerting(e.kind));

  return (
    <section className="space-y-6 border-t border-foreground/10 pt-8">
      <div className="flex items-center gap-2">
        <h3 className="text-[14px] font-medium text-foreground">Available connectors</h3>
        <TooltipInfo>
          Grouped by what they turn on. Bring whichever SIEM or EDR you already run — any one is
          enough to activate alerting.
        </TooltipInfo>
      </div>
      <CatalogGrid
        title="Detect & alert"
        note="Connect any ONE of these to turn on alerting. Splunk, CrowdStrike, Sentinel, Defender — same result."
        entries={detectAndAlert}
      />
      <CatalogGrid
        title="Business context"
        note="Sharpens which threats actually matter by mapping them to your assets and services."
        entries={businessContext}
      />
    </section>
  );
}

function CatalogGrid({
  title,
  note,
  entries,
}: {
  title: string;
  note: string;
  entries: CatalogEntry[];
}) {
  if (entries.length === 0) return null;
  return (
    <div>
      <div className="flex items-center gap-2">
        <h4 className="text-[13px] uppercase tracking-widest text-foreground/65">{title}</h4>
        <TooltipInfo>{note}</TooltipInfo>
      </div>
      <ul className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
        {entries.map((e) => (
          <li key={e.kind}>
            <Link
              href={`/profile/integrations/new?kind=${e.kind}`}
              className="block rounded-lg border border-foreground/10 bg-card p-3 transition-colors hover:border-foreground/20 hover:bg-foreground/[0.03]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[14px] font-medium text-foreground">{e.displayName}</span>
                {e.recommendedFirst && (
                  <span className="rounded-full border border-[hsl(var(--brand-cyan))]/30 bg-[hsl(var(--brand-cyan))]/10 px-1.5 py-0.5 text-[10px] uppercase tracking-widest text-[hsl(var(--brand-cyan))]">
                    Recommended
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[12px] text-foreground/65">{e.vendor}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ConnectorRow({ integration }: { integration: Integration }) {
  const i = integration;
  const syncEvents = useStore((s) => s.integrationSyncEvents);
  const outcome = customerOutcomeLine(i);
  const lastSync = adminLastSyncLine(i.id, syncEvents);
  const showCounters =
    i.pushCount24h > 0 || i.pullCount24h > 0;

  return (
    <Link
      href={`/profile/integrations/${i.id}`}
      className="block rounded-xl border border-foreground/10 bg-card p-4 transition-colors hover:border-foreground/15 hover:bg-foreground/[0.03]"
    >
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[14px] font-medium text-foreground">{i.displayName}</span>
            <span className="text-[13px] text-foreground/65">{i.vendor}</span>
          </div>
          {outcome && (
            <p className="mt-1 text-[13px] text-foreground/70">{outcome}</p>
          )}
          {lastSync && (
            <p className="mt-0.5 text-[12px] text-foreground/60">{lastSync}</p>
          )}
        </div>
        {showCounters && (
          <div className="flex items-center gap-5 text-[13px] text-foreground/70">
            {i.pushCount24h > 0 && (
              <Counter icon={ArrowUp} label="pushed" value={i.pushCount24h} />
            )}
            {i.pullCount24h > 0 && (
              <Counter icon={ArrowDown} label="received" value={i.pullCount24h} />
            )}
          </div>
        )}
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
      <span className="inline-flex items-center gap-1 font-mono tabular-nums text-foreground">
        <Icon className="h-3 w-3 text-foreground/70" />
        {value.toLocaleString()}
      </span>
      <span className="text-[11px] uppercase tracking-widest text-foreground/65">{label} · 7d</span>
    </span>
  );
}
