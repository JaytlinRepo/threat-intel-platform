"use client";

// Connector detail — one page handles all integration kinds.
// Layout is identical regardless of vendor; the *content* of each section
// adapts to the kind via small switch points. This is intentional: an analyst
// should be able to read any connector page without having to relearn it.

import { useParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { relativeTime } from "@/lib/utils";
import { ConnectionBadge } from "@/components/integrations/connection-badge";
import {
  customerConnectionState,
  customerOutcomeLine,
} from "@/lib/integrations/connection-state";
import {
  IntegrationsBackLink,
  IntegrationDetailField,
  IntegrationMappingSection,
  IntegrationOutcomeTile,
  formatIntegrationInterval,
} from "@/components/integrations/integration-detail-shared";
import { IntegrationRunSyncCard } from "@/components/integrations/integration-run-sync-card";
import { PROFILE_ADMIN_INTEGRATIONS_MESSAGE } from "@/lib/integrations/admin-sync-summary";
import { ProfileAdminDenied } from "@/components/profile/profile-detail-shared";
import { BRAND_NAME } from "@/lib/brand";
import { useIsAdmin } from "@/components/profile/use-current-user";
import { ArrowUp, CheckCircle2, CircleAlert, KeyRound, Pause, Play } from "lucide-react";

export default function ConnectorDetailPage() {
  const isAdmin = useIsAdmin();
  const params = useParams<{ id: string }>();
  const integration = useStore((s) => s.integrations.find((i) => i.id === params.id));
  const pause = useStore((s) => s.pauseIntegration);
  const resume = useStore((s) => s.resumeIntegration);

  if (!isAdmin) {
    return <ProfileAdminDenied message={PROFILE_ADMIN_INTEGRATIONS_MESSAGE} />;
  }

  if (!integration) {
    return (
      <div className="space-y-4">
        <IntegrationsBackLink label="Back to connectors" />
        <p className="text-[15px] text-foreground/70">Connector not found.</p>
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
        <IntegrationsBackLink />
      </div>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[20px] font-medium tracking-tight text-foreground">{i.displayName}</h2>
            <ConnectionBadge integration={i} />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[14px] text-foreground/70">
            <span>{i.vendor}</span>
            <span className="text-foreground/55">·</span>
            <span>
              {i.category === "detection_response"
                ? "Detection & response"
                : i.category === "organizational_context"
                  ? "Business context"
                  : "Threat intel feed"}
            </span>
          </div>
          {outcomeLine && <p className="mt-2 text-[14px] text-foreground/75">{outcomeLine}</p>}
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
              className="inline-flex items-center gap-1.5 rounded-full border border-foreground/15 bg-foreground/[0.03] px-3 py-1.5 text-[14px] text-foreground hover:bg-foreground/[0.06]"
            >
              <Pause className="h-3 w-3" />
              Pause
            </button>
          )}
          <button
            disabled
            title="Available in production — credential vault required."
            className="inline-flex items-center gap-1.5 rounded-full border border-foreground/10 px-3 py-1.5 text-[14px] text-foreground/65"
          >
            <KeyRound className="h-3 w-3" />
            Rotate credentials
          </button>
        </div>
      </header>

      <IntegrationRunSyncCard
        integrationId={i.id}
        kind={i.kind}
        category={i.category}
        workspaceId={i.workspaceId}
      />

      {connectionState !== "setup_needed" && (
        <section className="rounded-xl border border-foreground/10 bg-card p-5">
          <h3 className="text-[15px] font-medium text-foreground">Activity</h3>
          <p className="mt-0.5 text-[13px] text-foreground/70">
            {BRAND_NAME} monitors connection health — you&apos;ll hear from us if anything needs
            attention.
          </p>
          <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <IntegrationOutcomeTile
              label="Indicators pushed"
              value={i.pushCount24h.toLocaleString()}
              icon={ArrowUp}
            />
            <IntegrationOutcomeTile
              label="Telemetry received"
              value={i.pullCount24h.toLocaleString()}
            />
            <IntegrationOutcomeTile
              label="Last activity"
              value={lastActivityAt ? relativeTime(lastActivityAt) : "Pending"}
            />
          </dl>
        </section>
      )}

      <section className="rounded-xl border border-foreground/10 bg-card p-5">
        <h3 className="text-[15px] font-medium text-foreground">Configuration</h3>
        <p className="mt-0.5 text-[13px] text-foreground/70">
          Credentials live in the tenant&apos;s secret store; the platform reads them per call.
        </p>
        <dl className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3 text-[14px]">
          <IntegrationDetailField
            label="Auth"
            value={
              i.authConfigured ? (
                <span className="inline-flex items-center gap-1 text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  Configured
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300">
                  <CircleAlert className="h-3 w-3" />
                  Not configured
                </span>
              )
            }
          />
          {i.pushIntervalSeconds !== undefined && (
            <IntegrationDetailField
              label="Push cadence"
              value={`Every ${formatIntegrationInterval(i.pushIntervalSeconds)}`}
            />
          )}
          {i.pullIntervalSeconds !== undefined && (
            <IntegrationDetailField
              label={i.category === "threat_intel" ? "Poll cadence" : "Pull cadence"}
              value={`Every ${formatIntegrationInterval(i.pullIntervalSeconds)}`}
            />
          )}
          {i.pushSeverityThreshold && (
            <IntegrationDetailField
              label="Push severity threshold"
              value={
                <span className="font-mono uppercase tracking-widest text-[12px] text-foreground">
                  {i.pushSeverityThreshold}+
                </span>
              }
            />
          )}
          {i.pushTlpCeiling && (
            <IntegrationDetailField
              label="TLP ceiling"
              value={<span className="font-mono text-[13px] text-foreground">{i.pushTlpCeiling}</span>}
            />
          )}
          {i.pushAction && (
            <IntegrationDetailField
              label="Default push action"
              value={
                <span className="font-mono uppercase tracking-widest text-[12px] text-foreground">
                  {i.pushAction}
                </span>
              }
            />
          )}
          <IntegrationDetailField label="Configured" value={relativeTime(i.createdAt)} />
          <IntegrationDetailField label="Last updated" value={relativeTime(i.updatedAt)} />
        </dl>
      </section>

      {i.claimTypeMapping && (
        <IntegrationMappingSection
          title="Claim type mapping"
          description="How this feed's native schema lands in our typed claim vocabulary."
          mapping={i.claimTypeMapping}
        />
      )}

      {i.bypassCauseMapping && (
        <IntegrationMappingSection
          title="Bypass-cause mapping"
          description="When this connector reports a bypass, its native cause codes map into our enumerated taxonomy (§5.5)."
          mapping={i.bypassCauseMapping}
        />
      )}
    </div>
  );
}
