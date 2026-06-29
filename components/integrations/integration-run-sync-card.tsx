"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { IntegrationCredentialForm } from "@/components/integrations/integration-credential-form";
import { useCurrentUser } from "@/components/integrations/use-current-user";
import { loadIntegrationAuthAction, type IntegrationSyncResult } from "@/lib/integrations/actions";
import { runConnectorSync } from "@/lib/integrations/client-sync";
import { getCatalogEntry, isKindAdapterWired } from "@/lib/integration-catalog";
import { isWatchlistAwareKind, watchlistSyncSummary } from "@/lib/watchlist-connectors";
import { getParticipantWorkspaces } from "@/lib/consortium-hub";
import { isPersistenceEnabledClient } from "@/lib/persistence/config";
import type { IntegrationKind } from "@/lib/types";
import { CheckCircle2, CircleAlert, RefreshCw } from "lucide-react";

export function IntegrationRunSyncCard({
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
  const user = useCurrentUser();
  const indicators = useStore((s) => s.indicators);
  const ingestNormalizedClaims = useStore((s) => s.ingestNormalizedClaims);
  const ingestWorkspaceObservations = useStore((s) => s.ingestWorkspaceObservations);
  const ingestTenantAssets = useStore((s) => s.ingestTenantAssets);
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

  const pullsObservations =
    integrationKind === "splunk_es" || integrationKind === "microsoft_sentinel";
  const pullsAssets = integrationKind === "servicenow_cmdb";
  const persistenceOn = isPersistenceEnabledClient();
  const scheduledSync = persistenceOn && kind === "splunk_es" && !pullsObservations;
  const isDr = category === "detection_response";
  const participantList = getParticipantWorkspaces({
    workspaces,
    workspaceObservations,
    integrations,
  });

  useEffect(() => {
    if (!user) return;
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
  }, [integrationId, integrationKind, user]);

  if (!entry || !isKindAdapterWired(integrationKind)) {
    return (
      <section className="rounded-xl border border-amber-300/30 bg-amber-300/5 p-4">
        <div className="text-[12px] uppercase tracking-[0.18em] text-amber-300/85">
          Adapter not yet wired
        </div>
        <p className="mt-1 text-[13px] text-[#D6D8D8]/85">
          The framework recognises this kind ({kind}) but no concrete adapter has been built yet.
          Defender / CrowdStrike / GreyNoise / Mandiant / OTX / MISP / VirusTotal / Recorded Future /
          Abuse.ch are live; others land on the connector roadmap.
        </p>
      </section>
    );
  }

  if (!user) {
    return (
      <section className="rounded-xl border border-white/10 bg-card p-4 text-[14px] text-[#D6D8D8]/70">
        Loading analyst context…
      </section>
    );
  }

  if (isDr && !pullsObservations) {
    return (
      <section className="rounded-xl border border-white/10 bg-card p-4 space-y-3">
        <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">Outbound (push)</div>
        <p className="text-[13px] text-[#D6D8D8]/85">
          {entry.displayName} accepts indicator-block commands the platform sends when a verdict
          crosses your configured threshold. The push flow runs automatically — no manual sync button.
          Configure credentials below.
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
    if (!user) return;
    setBusy(true);
    setSummary(null);
    try {
      const integration = integrations.find((i) => i.id === integrationId);
      const result = await runConnectorSync({
        user,
        integrationId,
        kind: integrationKind,
        config,
        integration,
        indicators,
        watchlists,
        ingestNormalizedClaims,
        ingestWorkspaceObservations,
        ingestTenantAssets,
      });
      if (Object.values(config).some((v) => v.trim().length > 0)) {
        setServerConfigured(true);
      }
      setSummary(result);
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
            Pulls encounter rows from this partner&apos;s Splunk and normalizes them into workspace
            observations for consortium rollups. Requires consortium hub and a assigned partner
            workspace.
          </>
        ) : serverConfigured ? (
          <>Credentials saved for your environment. Click Run to pull telemetry into your tenant.</>
        ) : (
          <>
            Enter your environment credentials and click Run. Data stays in your tenant only.
          </>
        )}
      </p>
      {scheduledSync && serverConfigured && (
        <p className="text-[12px] text-[#D6D8D8]/55">
          Scheduled sync runs hourly when this connector is active and credentials are saved. Manual
          runs are still available anytime.
        </p>
      )}
      {pullsObservations && tenantFeatures.consortiumHub && participantList.length > 0 && (
        <div className="space-y-1">
          <label className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/65">
            Partner workspace
          </label>
          <select
            value={workspaceId ?? ""}
            onChange={(e) => assignIntegrationWorkspace(integrationId, e.target.value || undefined)}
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
        <IntegrationWatchlistSyncNote kind={integrationKind} watchlists={watchlists} />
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
      {summary && <IntegrationSyncSummary summary={summary} />}
    </section>
  );
}

function IntegrationWatchlistSyncNote({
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

export function IntegrationSyncSummary({ summary }: { summary: IntegrationSyncResult }) {
  const skipped = summary.outcome === "skipped";
  const ok = summary.outcome === "success";
  return (
    <div
      className={
        "rounded-md border p-3 text-[13px] " +
        (ok
          ? "border-emerald-300/30 bg-emerald-300/5 text-emerald-200/90"
          : skipped
            ? "border-sky-300/30 bg-sky-300/5 text-sky-200/90"
            : "border-amber-300/30 bg-amber-300/5 text-amber-200/90")
      }
    >
      <div className="flex items-center gap-2 font-medium">
        {ok ? (
          <CheckCircle2 className="h-3.5 w-3.5" />
        ) : (
          <CircleAlert className="h-3.5 w-3.5" />
        )}
        {ok ? "Sync complete" : skipped ? "Sync paused" : "Saved — ThreatGrid will verify"}
        <span className="ml-auto font-mono text-[12px] opacity-70">{summary.durationMs} ms</span>
      </div>
      {skipped ? (
        <p className="mt-1 text-[#D6D8D8]/85">
          {summary.errorMessage ??
            "Vendor quota is nearly exhausted — sync is paused to protect your allocation."}
        </p>
      ) : ok ? (
        <p className="mt-1 text-[#D6D8D8]/85">
          {(summary.tenantAssetsReceived ?? 0) > 0 ? (
            <>
              <span className="font-mono">{summary.tenantAssetsReceived}</span> assets synced ·{" "}
              <span className="font-mono">{summary.tenantAssetsCreated}</span> new ·{" "}
              <span className="font-mono">{summary.tenantAssetsUpdated}</span> updated.
            </>
          ) : summary.observationsReceived > 0 ? (
            <>
              <span className="font-mono">{summary.observationsReceived}</span> partner observations
              · <span className="font-mono">{summary.observationsCreated}</span> new ·{" "}
              <span className="font-mono">{summary.observationsUpdated}</span> updated.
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
          Credentials saved. ThreatGrid will verify the connection and start syncing — contact support
          if indicators aren&apos;t flowing within a day.
        </p>
      )}
    </div>
  );
}
