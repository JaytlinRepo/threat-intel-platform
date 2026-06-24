"use client";

// Connector detail — one page handles all integration kinds.
// Layout is identical regardless of vendor; the *content* of each section
// adapts to the kind via small switch points. This is intentional: an analyst
// should be able to read any connector page without having to relearn it.
//
// Sections (top to bottom):
//   1. Header — vendor / display name / connection state / quick actions (pause, resume)
//   2. Run sync — paste API key, hit Run, see indicators land in inventory
//   3. Outcomes — what flowed through this connector (customer-facing)
//   4. Configuration — auth, cadence, push policy (D&R) or claim mapping (TI)

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { relativeTime } from "@/lib/utils";
import { ConnectionBadge } from "@/components/integrations/connection-badge";
import {
  customerConnectionState,
  customerOutcomeLine,
} from "@/lib/integrations/connection-state";
import { IntegrationCredentialForm } from "@/components/integrations/integration-credential-form";
import {
  loadIntegrationAuthAction,
  runIntegrationSyncAction,
  saveIntegrationAuthAction,
  type IntegrationSyncResult,
} from "@/lib/integrations/actions";
import {
  getCatalogEntry,
  isKindAdapterWired,
  sourceIdForKind,
} from "@/lib/integration-catalog";
import {
  isWatchlistAwareKind,
  watchlistSyncSummary,
} from "@/lib/watchlist-connectors";
import { getParticipantWorkspaces } from "@/lib/consortium-hub";
import { syncInventoryForPull } from "@/lib/integration-bootstrap-iocs";
import type { IntegrationKind } from "@/lib/types";
import { isPersistenceEnabledClient } from "@/lib/persistence/config";
import {
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  CircleAlert,
  KeyRound,
  Pause,
  Play,
  RefreshCw,
} from "lucide-react";

export default function ConnectorDetailPage() {
  const params = useParams<{ id: string }>();
  const integration = useStore((s) => s.integrations.find((i) => i.id === params.id));
  const pause = useStore((s) => s.pauseIntegration);
  const resume = useStore((s) => s.resumeIntegration);

  if (!integration) {
    return (
      <div className="space-y-4">
        <Link
          href="/profile/integrations"
          className="inline-flex items-center gap-1.5 text-[15px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to connectors
        </Link>
        <p className="text-[15px] text-[#D6D8D8]/70">Connector not found.</p>
      </div>
    );
  }

  const i = integration;
  const isPaused = i.status === "paused";
  const connectionState = customerConnectionState(i);
  const outcomeLine = customerOutcomeLine(i);
  const lastActivityAt = i.lastPullAt || i.lastPushAt;

  return (
    <div className="space-y-8">
      <div>
        <Link
          href="/profile/integrations"
          className="inline-flex items-center gap-1.5 text-[14px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
        >
          <ArrowLeft className="h-3 w-3" />
          Connectors
        </Link>
      </div>

      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[20px] font-medium tracking-tight text-[#D6D8D8]">
              {i.displayName}
            </h2>
            <ConnectionBadge integration={i} />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[14px] text-[#D6D8D8]/70">
            <span>{i.vendor}</span>
            <span className="text-[#D6D8D8]/55">·</span>
            <span>
              {i.category === "detection_response"
                ? "Detection & response"
                : "Threat intel feed"}
            </span>
          </div>
          {outcomeLine && (
            <p className="mt-2 text-[14px] text-[#D6D8D8]/75">{outcomeLine}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isPaused ? (
            <button
              onClick={() => resume(i.id)}
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/5 px-3 py-1.5 text-[14px] text-emerald-300 hover:bg-emerald-400/10"
            >
              <Play className="h-3 w-3" />
              Resume
            </button>
          ) : (
            <button
              onClick={() => pause(i.id)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.03] px-3 py-1.5 text-[14px] text-[#D6D8D8] hover:bg-white/[0.06]"
            >
              <Pause className="h-3 w-3" />
              Pause
            </button>
          )}
          <button
            disabled
            title="Available in production — credential vault required."
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-[14px] text-[#D6D8D8]/65"
          >
            <KeyRound className="h-3 w-3" />
            Rotate credentials
          </button>
        </div>
      </header>

      <RunSyncCard
        integrationId={i.id}
        kind={i.kind}
        category={i.category}
        workspaceId={i.workspaceId}
      />

      {/* Outcomes — what the customer cares about */}
      {connectionState !== "setup_needed" && (
        <section className="rounded-xl border border-white/10 bg-card p-5">
          <h3 className="text-[15px] font-medium text-[#D6D8D8]">Activity</h3>
          <p className="mt-0.5 text-[13px] text-[#D6D8D8]/70">
            ThreatGrid monitors connection health — you&apos;ll hear from us if anything needs
            attention.
          </p>
          <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <OutcomeTile
              label="Indicators shared"
              value={i.pushCount24h.toLocaleString()}
              icon={ArrowUp}
            />
            <OutcomeTile
              label="Telemetry received"
              value={i.pullCount24h.toLocaleString()}
            />
            <OutcomeTile
              label="Last activity"
              value={lastActivityAt ? relativeTime(lastActivityAt) : "Pending"}
            />
          </dl>
        </section>
      )}

      {/* Configuration */}
      <section className="rounded-xl border border-white/10 bg-card p-5">
        <h3 className="text-[15px] font-medium text-[#D6D8D8]">Configuration</h3>
        <p className="mt-0.5 text-[13px] text-[#D6D8D8]/70">
          Credentials live in the tenant's secret store; the platform reads them per call.
        </p>
        <dl className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3 text-[14px]">
          <Field
            label="Auth"
            value={
              i.authConfigured ? (
                <span className="inline-flex items-center gap-1 text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  Configured
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <CircleAlert className="h-3 w-3" />
                  Not configured
                </span>
              )
            }
          />
          {i.pushIntervalSeconds !== undefined && (
            <Field label="Push cadence" value={`Every ${formatInterval(i.pushIntervalSeconds)}`} />
          )}
          {i.pullIntervalSeconds !== undefined && (
            <Field
              label={i.category === "threat_intel" ? "Poll cadence" : "Pull cadence"}
              value={`Every ${formatInterval(i.pullIntervalSeconds)}`}
            />
          )}
          {i.pushSeverityThreshold && (
            <Field
              label="Push severity threshold"
              value={
                <span className="font-mono uppercase tracking-widest text-[12px] text-[#D6D8D8]">
                  {i.pushSeverityThreshold}+
                </span>
              }
            />
          )}
          {i.pushTlpCeiling && (
            <Field
              label="TLP ceiling"
              value={
                <span className="font-mono text-[13px] text-[#D6D8D8]">{i.pushTlpCeiling}</span>
              }
            />
          )}
          {i.pushAction && (
            <Field
              label="Default push action"
              value={
                <span className="font-mono uppercase tracking-widest text-[12px] text-[#D6D8D8]">
                  {i.pushAction}
                </span>
              }
            />
          )}
          <Field label="Configured" value={relativeTime(i.createdAt)} />
          <Field label="Last updated" value={relativeTime(i.updatedAt)} />
        </dl>
      </section>

      {/* Claim type mapping — threat intel feeds */}
      {i.claimTypeMapping && Object.keys(i.claimTypeMapping).length > 0 && (
        <section className="rounded-xl border border-white/10 bg-card p-5">
          <h3 className="text-[15px] font-medium text-[#D6D8D8]">Claim type mapping</h3>
          <p className="mt-0.5 text-[13px] text-[#D6D8D8]/70">
            How this feed's native schema lands in our typed claim vocabulary.
          </p>
          <ul className="mt-4 divide-y divide-white/5 rounded-md border border-white/5">
            {Object.entries(i.claimTypeMapping).map(([native, mapped]) => (
              <li key={native} className="flex items-center justify-between gap-3 px-3 py-2 text-[14px]">
                <span className="font-mono text-[#D6D8D8]/70">{native}</span>
                <span className="text-[#D6D8D8]/55">→</span>
                <span className="font-mono text-[#D6D8D8]">{mapped}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Bypass-cause mapping — D&R */}
      {i.bypassCauseMapping && Object.keys(i.bypassCauseMapping).length > 0 && (
        <section className="rounded-xl border border-white/10 bg-card p-5">
          <h3 className="text-[15px] font-medium text-[#D6D8D8]">Bypass-cause mapping</h3>
          <p className="mt-0.5 text-[13px] text-[#D6D8D8]/70">
            When this connector reports a bypass, its native cause codes map into our
            enumerated taxonomy (§5.5).
          </p>
          <ul className="mt-4 divide-y divide-white/5 rounded-md border border-white/5">
            {Object.entries(i.bypassCauseMapping).map(([native, mapped]) => (
              <li key={native} className="flex items-center justify-between gap-3 px-3 py-2 text-[14px]">
                <span className="font-mono text-[#D6D8D8]/70">{native}</span>
                <span className="text-[#D6D8D8]/55">→</span>
                <span className="font-mono text-[#D6D8D8]">{mapped}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

    </div>
  );
}

function OutcomeTile({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-4 py-3">
      <div className="text-[12px] uppercase tracking-[0.14em] text-[#D6D8D8]/65">{label}</div>
      <div className="mt-1 flex items-center gap-1.5 font-mono text-[18px] tabular-nums text-[#D6D8D8]">
        {Icon && <Icon className="h-3.5 w-3.5 text-[#D6D8D8]/55" />}
        {value}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-white/5 pb-2">
      <dt className="text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/65">{label}</dt>
      <dd className="text-[14px] text-[#D6D8D8]">{value}</dd>
    </div>
  );
}

function formatInterval(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  return `${Math.round(seconds / 3600)} h`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Run-sync card — credentials live server-side; sync runs on the server.

function RunSyncCard({
  integrationId,
  kind,
  category,
  workspaceId,
}: {
  integrationId: string;
  kind: string;
  category: string;
  workspaceId?: string;
}) {
  const integrationKind = kind as IntegrationKind;
  const entry = getCatalogEntry(integrationKind);
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const indicators = useStore((s) => s.indicators);
  const ingestNormalizedClaims = useStore((s) => s.ingestNormalizedClaims);
  const watchlists = useStore((s) => s.watchlists);
  const tenantFeatures = useStore((s) => s.tenantFeatures);
  const workspaces = useStore((s) => s.workspaces);
  const workspaceObservations = useStore((s) => s.workspaceObservations);
  const integrations = useStore((s) => s.integrations);
  const assignIntegrationWorkspace = useStore((s) => s.assignIntegrationWorkspace);
  const [config, setConfig] = useState<Record<string, string>>({});
  const [serverConfigured, setServerConfigured] = useState(false);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<IntegrationSyncResult | null>(null);

  const pullsObservations = integrationKind === "splunk_es";
  const persistenceOn = isPersistenceEnabledClient();
  const scheduledSync =
    persistenceOn && kind === "splunk_es" && !pullsObservations;
  const isDr = category === "detection_response";
  const participantList = getParticipantWorkspaces({
    workspaces,
    workspaceObservations,
    integrations,
  });

  useEffect(() => {
    let cancelled = false;
    void loadIntegrationAuthAction({
      role: user.role,
      actorId: user.id,
      integrationId,
      kind: integrationKind,
    }).then(({ config: loaded, configured }) => {
      if (!cancelled) {
        setConfig(loaded);
        setServerConfigured(configured);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [integrationId, kind, user.role]);

  if (!entry || !isKindAdapterWired(integrationKind)) {
    return (
      <section className="rounded-xl border border-amber-300/30 bg-amber-300/5 p-4">
        <div className="text-[12px] uppercase tracking-[0.18em] text-amber-300/85">
          Adapter not yet wired
        </div>
        <p className="mt-1 text-[13px] text-[#D6D8D8]/85">
          The framework recognises this kind ({kind}) but no concrete adapter
          has been built yet. Defender / CrowdStrike / GreyNoise / Mandiant / OTX /
          MISP / VirusTotal / Recorded Future / Abuse.ch are
          live; others land on the connector roadmap.
        </p>
      </section>
    );
  }

  // D&R adapters without observation pull are push-only.
  if (isDr && !pullsObservations) {
    return (
      <section className="rounded-xl border border-white/10 bg-card p-4 space-y-3">
        <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
          Outbound (push)
        </div>
        <p className="text-[13px] text-[#D6D8D8]/85">
          {entry.displayName} accepts indicator-block commands the
          platform sends when a verdict crosses your configured threshold. The
          push flow runs automatically — no manual sync button. Configure
          credentials below.
        </p>
        <IntegrationCredentialForm
          kind={integrationKind}
          integrationId={integrationId}
          role={user.role}
          actorId={user.id}
          config={config}
          onChange={setConfig}
          serverConfigured={serverConfigured}
        />
      </section>
    );
  }

  async function runSync() {
    setBusy(true);
    setSummary(null);
    try {
      const hasNewValues = Object.values(config).some((v) => v.trim().length > 0);
      if (hasNewValues) {
        await saveIntegrationAuthAction({
          role: user.role,
          actorId: user.id,
          integrationId,
          kind: integrationKind,
          config,
        });
        setServerConfigured(true);
      }

      const integration = integrations.find((i) => i.id === integrationId);
      const result = await runIntegrationSyncAction({
        role: user.role,
        actorId: user.id,
        integrationId,
        kind: integrationKind,
        workspaceId: integration?.workspaceId,
        bypassCauseMapping: integration?.bypassCauseMapping,
        watchlists,
        inventoryIndicators: syncInventoryForPull(
          indicators.map((i) => ({ type: i.type, value: i.value })),
          integrationKind
        ),
        lastPullAt: integration?.lastPullAt,
      });

      if (result.claims?.length) {
        const persisted = ingestNormalizedClaims({
          integrationId,
          sourceId: sourceIdForKind(integrationKind),
          claims: result.claims,
          outcome: result.outcome,
          durationMs: result.durationMs,
          quotaUsedPct: result.quotaUsedPct,
          errorMessage: result.errorMessage,
          recordCount: result.claims.length,
        });
        setSummary({
          ...result,
          indicatorsCreated: persisted.indicatorsCreated,
          indicatorsUpdated: persisted.indicatorsUpdated,
          evidenceCreated: persisted.evidenceCreated,
        });
      } else {
        setSummary(result);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-xl border border-white/10 bg-card p-4 space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
          {pullsObservations ? "Inbound (partner observations)" : "Run sync"}
        </div>
        <button
          type="button"
          onClick={runSync}
          disabled={busy || (pullsObservations && tenantFeatures.consortiumHub && !workspaceId)}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#D6D8D8] px-3 py-1.5 text-[13px] font-medium text-[#0F1523] hover:bg-white disabled:opacity-50"
        >
          <RefreshCw className={"h-3 w-3 " + (busy ? "animate-spin" : "")} />
          {busy ? "Running…" : "Run sync now"}
        </button>
      </div>
      <p className="text-[12px] text-[#D6D8D8]/65">
        {pullsObservations ? (
          <>
            Pulls encounter rows from this partner&apos;s Splunk and normalizes them into
            workspace observations for consortium rollups. Requires consortium hub and a
            assigned partner workspace.
          </>
        ) : serverConfigured ? (
          <>
            Credentials saved for your environment. Click Run to pull telemetry into your tenant.
          </>
        ) : (
          <>
            Enter your environment credentials and click Run. Data stays in your tenant only.
          </>
        )}
      </p>
      {scheduledSync && serverConfigured && (
        <p className="text-[12px] text-[#D6D8D8]/55">
          Scheduled sync runs hourly when this connector is active and credentials are saved.
          Manual runs are still available anytime.
        </p>
      )}
      {pullsObservations && tenantFeatures.consortiumHub && participantList.length > 0 && (
        <div className="space-y-1">
          <label className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/65">
            Partner workspace
          </label>
          <select
            value={workspaceId ?? ""}
            onChange={(e) =>
              assignIntegrationWorkspace(integrationId, e.target.value || undefined)
            }
            className="w-full max-w-md rounded-md border border-white/15 bg-white/[0.03] px-3 py-2 text-[14px] text-[#D6D8D8]"
          >
            <option value="">Select workspace…</option>
            {participantList.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {!pullsObservations && (
        <WatchlistSyncNote kind={integrationKind} watchlists={watchlists} />
      )}
      <IntegrationCredentialForm
        kind={integrationKind}
        integrationId={integrationId}
        role={user.role}
        actorId={user.id}
        config={config}
        onChange={setConfig}
        serverConfigured={serverConfigured}
      />
      {summary && <SummaryBlock summary={summary} />}
    </section>
  );
}

function WatchlistSyncNote({
  kind,
  watchlists,
}: {
  kind: IntegrationKind;
  watchlists: ReturnType<typeof useStore.getState>["watchlists"];
}) {
  if (!isWatchlistAwareKind(kind)) return null;
  const summary = watchlistSyncSummary(kind, watchlists);
  if (!summary || summary.watchlistCount === 0) {
    return (
      <div className="rounded-md border border-dashed border-white/15 bg-white/[0.02] px-3 py-2.5 text-[12px] text-[#D6D8D8]/70">
        No workbench watchlists yet —{" "}
        <Link href="/workbench/watchlists" className="underline underline-offset-2 text-[#D6D8D8]">
          create one
        </Link>{" "}
        to drive {kind === "greynoise" ? "IP enrichment" : "entity lookups"} on sync.
      </div>
    );
  }

  const detail =
    kind === "greynoise"
      ? `${summary.ipCount ?? 0} IP${summary.ipCount === 1 ? "" : "s"} from ${summary.watchlistCount} watchlist${summary.watchlistCount === 1 ? "" : "s"} (${summary.valueCount} total values; non-IPs skipped)`
      : `${summary.valueCount} value${summary.valueCount === 1 ? "" : "s"} from ${summary.watchlistCount} watchlist${summary.watchlistCount === 1 ? "" : "s"}`;

  return (
    <div className="rounded-md border border-[hsl(var(--brand-cyan)/0.25)] bg-[hsl(var(--brand-cyan)/0.05)] px-3 py-2.5 text-[12px] text-[#D6D8D8]/80">
      Sync will query your{" "}
      <Link href="/workbench/watchlists" className="underline underline-offset-2 text-[#D6D8D8]">
        workbench watchlists
      </Link>
      : {detail}.
    </div>
  );
}

function SummaryBlock({ summary }: { summary: IntegrationSyncResult }) {
  const ok = summary.outcome === "success";
  return (
    <div
      className={
        "rounded-md border p-3 text-[13px] " +
        (ok
          ? "border-emerald-300/30 bg-emerald-300/5 text-emerald-200/90"
          : "border-amber-300/30 bg-amber-300/5 text-amber-200/90")
      }
    >
      <div className="flex items-center gap-2 font-medium">
        {ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <CircleAlert className="h-3.5 w-3.5" />}
        {ok ? "Sync complete" : "Saved — ThreatGrid will verify"}
        <span className="ml-auto font-mono text-[12px] opacity-70">
          {summary.durationMs} ms
        </span>
      </div>
      {ok ? (
        <p className="mt-1 text-[#D6D8D8]/85">
          {summary.observationsReceived > 0 ? (
            <>
              <span className="font-mono">{summary.observationsReceived}</span> partner
              observations · <span className="font-mono">{summary.observationsCreated}</span>{" "}
              new · <span className="font-mono">{summary.observationsUpdated}</span> updated.
            </>
          ) : (
            <>
              <span className="font-mono">{summary.claimsReceived}</span> claims received ·{" "}
              <span className="font-mono">{summary.indicatorsCreated}</span> new indicators ·{" "}
              <span className="font-mono">{summary.indicatorsUpdated}</span> updated ·{" "}
              <span className="font-mono">{summary.evidenceCreated}</span> evidence rows.
            </>
          )}
        </p>
      ) : (
        <p className="mt-1 text-[#D6D8D8]/85">
          Credentials saved. ThreatGrid will verify the connection and start syncing — contact
          support if indicators aren&apos;t flowing within a day.
        </p>
      )}
    </div>
  );
}
