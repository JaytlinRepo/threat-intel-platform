"use client";

import { useCurrentUser } from "@/components/integrations/use-current-user";
import { IntegrationsBackLink } from "@/components/integrations/integration-detail-shared";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import {
  customerConnectorCatalogEntries,
  getCatalogEntry,
  isCustomerConnectorKind,
  isKindAdapterWired,
  type CatalogEntry,
} from "@/lib/integration-catalog";
import { saveIntegrationAuthAction } from "@/lib/integrations/actions";
import type { TestConnectionResult } from "@/lib/integrations/test-connection";
import { userFacingError } from "@/lib/user-facing-errors";
import { IntegrationCredentialForm } from "@/components/integrations/integration-credential-form";
import type { IntegrationKind } from "@/lib/types";
import { PROFILE_ADMIN_INTEGRATIONS_MESSAGE } from "@/lib/integrations/admin-sync-summary";
import { ProfileAdminDenied } from "@/components/profile/profile-detail-shared";
import { useIsAdmin } from "@/components/profile/use-current-user";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { CheckCircle2, Plug } from "lucide-react";

export default function AddConnectorPage() {
  const isAdmin = useIsAdmin();
  const router = useRouter();
  const params = useSearchParams();
  const preselect = params.get("kind") as IntegrationKind | null;

  const existing = useStore((s) => s.integrations);
  const addIntegration = useStore((s) => s.addIntegration);
  const currentUser = useCurrentUser();
  const existingKinds = useMemo(() => new Set(existing.map((i) => i.kind)), [existing]);
  const [connectError, setConnectError] = useState<string | null>(null);

  const catalog = customerConnectorCatalogEntries();
  const initial =
    preselect && isCustomerConnectorKind(preselect) ? getCatalogEntry(preselect) ?? null : null;
  const [selected, setSelected] = useState<CatalogEntry | null>(initial);

  if (!isAdmin) {
    return <ProfileAdminDenied message={PROFILE_ADMIN_INTEGRATIONS_MESSAGE} />;
  }

  return (
    <div className="space-y-6">
      <IntegrationsBackLink />

      <header>
        <div className="flex items-center gap-2">
          <h2 className="text-[18px] font-medium tracking-tight text-foreground">Add connector</h2>
          <TooltipInfo>
            Connect an environment data source from your SIEM or EDR stack. Vendor enrichment
            (VirusTotal, GreyNoise, AbuseIPDB) is included with the platform — not configured here.
          </TooltipInfo>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6">
        <div className="space-y-6">
          <CatalogSection
            title="Detection & response"
            entries={catalog.filter((c) => c.category === "detection_response")}
            existingKinds={existingKinds}
            selected={selected}
            onSelect={setSelected}
          />
        </div>

        <aside className="lg:sticky lg:top-6 self-start rounded-xl border border-foreground/10 bg-card p-5">
          {!selected ? (
            <div className="flex h-64 flex-col items-center justify-center text-center">
              <Plug className="h-5 w-5 text-foreground/65" />
              <p className="mt-3 text-[14px] text-foreground/70">
                Pick a connector to configure credentials for your environment.
              </p>
            </div>
          ) : !isKindAdapterWired(selected.kind) ? (
            <div className="space-y-3">
              <h3 className="text-[14px] font-medium text-foreground">{selected.displayName}</h3>
              <p className="text-[13px] text-foreground/70">
                This connector is not available yet. Choose Splunk ES, Microsoft Defender, or
                CrowdStrike Falcon.
              </p>
            </div>
          ) : !currentUser ? (
            <div className="flex h-64 flex-col items-center justify-center text-center text-[14px] text-foreground/70">
              Loading analyst context…
            </div>
          ) : (
            <ConfigDrawer
              entry={selected}
              alreadyConfigured={existingKinds.has(selected.kind)}
              connectError={connectError}
              currentUser={currentUser}
              onSubmit={async (config) => {
                if (!currentUser) {
                  setConnectError("Sign in to configure connectors.");
                  return;
                }
                setConnectError(null);
                const hasCreds = Object.values(config).some((v) => v.trim().length > 0);
                const integration = addIntegration({
                  kind: selected.kind,
                  authConfigured: hasCreds,
                });
                try {
                  if (hasCreds) {
                    await saveIntegrationAuthAction({
                      role: currentUser.role,
                      actorId: currentUser.id,
                      integrationId: integration.id,
                      kind: selected.kind,
                      config,
                    });
                  }
                  router.push(`/profile/integrations/${integration.id}`);
                } catch (err) {
                  setConnectError(userFacingError(err, "save_credentials"));
                  throw err;
                }
              }}
            />
          )}
        </aside>
      </div>
    </div>
  );
}

function CatalogSection({
  title,
  entries,
  existingKinds,
  selected,
  onSelect,
}: {
  title: string;
  entries: CatalogEntry[];
  existingKinds: Set<IntegrationKind>;
  selected: CatalogEntry | null;
  onSelect: (e: CatalogEntry) => void;
}) {
  if (entries.length === 0) return null;
  return (
    <section>
      <h3 className="text-[15px] font-medium text-foreground">{title}</h3>
      <ul className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
        {entries.map((e) => {
          const isExisting = existingKinds.has(e.kind);
          const isSelected = selected?.kind === e.kind;
          return (
            <li key={e.kind}>
              <button
                type="button"
                onClick={() => onSelect(e)}
                className={
                  "w-full text-left rounded-lg border p-3 transition-colors " +
                  (isSelected
                    ? "border-foreground/40 bg-foreground/[0.04] dark:bg-black/20"
                    : isExisting
                      ? "border-foreground/5 bg-card/40 text-foreground/70 hover:border-foreground/15"
                      : "border-foreground/10 bg-card hover:border-foreground/20 hover:bg-foreground/[0.03]")
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[15px] font-medium text-foreground">{e.displayName}</span>
                  {isExisting ? (
                    <span className="rounded-full border border-emerald-400/20 bg-emerald-400/5 px-1.5 py-0.5 text-[11px] uppercase tracking-widest text-emerald-300/80">
                      Connected
                    </span>
                  ) : e.recommendedFirst ? (
                    <span className="text-[10px] uppercase tracking-widest text-[hsl(var(--brand-cyan))]">
                      Start here
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 text-[13px] text-foreground/70">{e.vendor}</p>
                <p className="mt-1.5 text-[13px] leading-snug text-foreground/70">{e.blurb}</p>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ConfigDrawer({
  entry,
  alreadyConfigured,
  connectError,
  currentUser,
  onSubmit,
}: {
  entry: CatalogEntry;
  alreadyConfigured: boolean;
  connectError: string | null;
  currentUser: { id: string; role: import("@/lib/types").Role };
  onSubmit: (config: Record<string, string>) => Promise<void>;
}) {
  const [config, setConfig] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<TestConnectionResult | null>(null);

  if (done) {
    return (
      <div className="flex flex-col items-start gap-3">
        <CheckCircle2 className="h-5 w-5 text-emerald-300" />
        <p className="text-[15px] font-medium text-foreground">Connecting…</p>
      </div>
    );
  }

  const errorMessage = localError ?? connectError;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setBusy(true);
        setLocalError(null);
        void onSubmit(config)
          .then(() => {
            setDone(true);
          })
          .catch((err) => {
            setLocalError(userFacingError(err, "save_credentials"));
            setBusy(false);
          });
      }}
      className="space-y-4"
    >
      <div>
        <h3 className="text-[14px] font-medium text-foreground">{entry.displayName}</h3>
        <p className="mt-0.5 text-[13px] text-foreground/70">{entry.vendor}</p>
        {alreadyConfigured && (
          <p className="mt-2 rounded-md border border-amber-400/20 bg-amber-400/5 px-2 py-1.5 text-[13px] text-amber-800 dark:text-amber-300">
            You already have a {entry.displayName} connector. This adds a second instance.
          </p>
        )}
      </div>

      <IntegrationCredentialForm
        kind={entry.kind}
        role={currentUser.role}
        actorId={currentUser.id}
        config={config}
        onChange={setConfig}
        requireTestBeforeSubmit
        onTestResult={setTestResult}
      />

      <div className="rounded-md border border-foreground/5 bg-foreground/[0.04] dark:bg-black/20 p-3 text-[13px] text-foreground/70">
        Credentials are encrypted per tenant on the server and used only to reach your environment.
      </div>

      {errorMessage && (
        <p className="text-[13px] text-rose-700 dark:text-rose-300">{errorMessage}</p>
      )}

      <button
        type="submit"
        disabled={busy || !testResult?.ok}
        className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-foreground/30 bg-foreground/[0.03] px-4 py-2 text-[14px] font-medium text-foreground hover:border-foreground/60 disabled:opacity-70"
      >
        <Plug className="h-3 w-3" />
        {busy ? "Saving…" : testResult?.ok ? "Connect" : "Test connection to continue"}
      </button>
    </form>
  );
}
