"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { useCurrentUser } from "@/components/integrations/use-current-user";
import { IntegrationsBackLink } from "@/components/integrations/integration-detail-shared";
import { runConnectorSync } from "@/lib/integrations/client-sync";
import type { IntegrationSyncResult } from "@/lib/integrations/actions";
import {
  recommendedFirstConnector,
} from "@/lib/integration-catalog";
import { markOnboardingComplete } from "@/lib/onboarding";
import { IntegrationCredentialForm } from "@/components/integrations/integration-credential-form";
import type { TestConnectionResult } from "@/lib/integrations/test-connection";
import { PROFILE_ADMIN_INTEGRATIONS_MESSAGE } from "@/lib/integrations/admin-sync-summary";
import { ProfileAdminDenied } from "@/components/profile/profile-detail-shared";
import { useIsAdmin } from "@/components/profile/use-current-user";
import { ArrowRight, CheckCircle2, RefreshCw } from "lucide-react";

type Step = "welcome" | "credentials" | "sync" | "done";

export default function IntegrationSetupPage() {
  const isAdmin = useIsAdmin();
  const router = useRouter();
  const user = useCurrentUser();
  const addIntegration = useStore((s) => s.addIntegration);
  const indicators = useStore((s) => s.indicators);
  const watchlists = useStore((s) => s.watchlists);
  const integrations = useStore((s) => s.integrations);
  const entry = recommendedFirstConnector();

  const [step, setStep] = useState<Step>("welcome");
  const [config, setConfig] = useState<Record<string, string>>({});
  const [integrationId, setIntegrationId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<IntegrationSyncResult | null>(null);
  const [testResult, setTestResult] = useState<TestConnectionResult | null>(null);

  async function runFirstSync(id: string) {
    if (!user) return;
    setBusy(true);
    try {
      const result = await runConnectorSync({
        user,
        integrationId: id,
        kind: entry.kind,
        config,
        integration: integrations.find((i) => i.id === id),
        indicators,
        watchlists,
      });
      setSummary(result);
      setStep("done");
      markOnboardingComplete();
    } finally {
      setBusy(false);
    }
  }

  if (!isAdmin) {
    return <ProfileAdminDenied message={PROFILE_ADMIN_INTEGRATIONS_MESSAGE} />;
  }

  if (!user) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-[14px] text-foreground/70">
        Loading analyst context…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-8">
      <IntegrationsBackLink />

      <header>
        <p className="text-[12px] uppercase tracking-[0.2em] text-foreground/55">Optional setup</p>
        <h2 className="mt-1 text-[20px] font-medium tracking-tight text-foreground">
          Connect your environment
        </h2>
      </header>

      <ol className="flex gap-2 text-[11px] uppercase tracking-widest text-foreground/55">
        {(["welcome", "credentials", "sync", "done"] as Step[]).map((s, i) => (
          <li
            key={s}
            className={
              step === s
                ? "text-[hsl(var(--brand-cyan))]"
                : ["welcome", "credentials", "sync", "done"].indexOf(step) > i
                  ? "text-foreground/70"
                  : ""
            }
          >
            {i + 1}. {s}
          </li>
        ))}
      </ol>

      {step === "welcome" && (
        <section className="space-y-4 rounded-xl border border-foreground/10 bg-card p-6">
          <p className="text-[15px] leading-relaxed text-foreground/85">
            Vendor enrichment is already included — open any indicator to see VirusTotal, GreyNoise,
            and AbuseIPDB context without setup.
          </p>
          <p className="text-[14px] text-foreground/70">
            This wizard is optional: connect{" "}
            <strong className="font-medium text-foreground">{entry.displayName}</strong> to pull
            detection and block telemetry from your environment into the platform.
          </p>
          <button
            type="button"
            onClick={() => setStep("credentials")}
            className="inline-flex items-center gap-2 rounded-full border border-foreground/30 bg-foreground/[0.04] dark:bg-black/20 px-4 py-2 text-[14px] font-medium text-foreground hover:bg-foreground/[0.06]"
          >
            Continue
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <Link
            href="/workbench/indicators"
            className="block text-[13px] text-foreground/60 underline underline-offset-2 hover:text-foreground"
          >
            Skip — go to indicators
          </Link>
        </section>
      )}

      {step === "credentials" && (
        <section className="space-y-4 rounded-xl border border-foreground/10 bg-card p-6">
          <h3 className="text-[15px] font-medium text-foreground">{entry.displayName}</h3>
          <p className="text-[13px] text-foreground/70">
            Paste credentials from your {entry.vendor} deployment. These stay in your tenant and
            are never shared with other organizations.
          </p>
          <IntegrationCredentialForm
            kind={entry.kind}
            role={user.role}
            actorId={user.id}
            config={config}
            onChange={setConfig}
            requireTestBeforeSubmit
            onTestResult={setTestResult}
          />
          <button
            type="button"
            disabled={!testResult?.ok}
            onClick={() => {
              const integration = addIntegration({
                kind: entry.kind,
                authConfigured: true,
              });
              setIntegrationId(integration.id);
              setStep("sync");
            }}
            className="inline-flex items-center gap-2 rounded-full border border-foreground/30 px-4 py-2 text-[14px] font-medium text-foreground disabled:opacity-50"
          >
            Save &amp; continue
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </section>
      )}

      {step === "sync" && integrationId && (
        <section className="space-y-4 rounded-xl border border-foreground/10 bg-card p-6">
          <h3 className="text-[15px] font-medium text-foreground">Run your first sync</h3>
          <p className="text-[13px] text-foreground/70">
            Pull encounter telemetry from {entry.displayName} into your tenant.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => runFirstSync(integrationId)}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-[14px] font-medium text-primary-foreground disabled:opacity-50"
          >
            <RefreshCw className={"h-4 w-4 " + (busy ? "animate-spin" : "")} />
            {busy ? "Syncing…" : "Run sync now"}
          </button>
        </section>
      )}

      {step === "done" && summary && (
        <section className="space-y-4 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-6">
          <CheckCircle2 className="h-6 w-6 text-emerald-300" />
          <h3 className="text-[16px] font-medium text-foreground">First sync complete</h3>
          <p className="text-[14px] text-foreground/85">
            {summary.observationsReceived != null && summary.observationsReceived > 0
              ? `${summary.observationsReceived} observations ingested`
              : summary.claimsReceived > 0
                ? `${summary.claimsReceived} claims ingested`
                : "Sync finished — check connector detail for results"}
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/workbench/indicators"
              className="inline-flex items-center rounded-full border border-foreground/30 px-4 py-2 text-[14px] font-medium text-foreground"
            >
              View inventory
            </Link>
            <button
              type="button"
              onClick={() => router.push(`/profile/integrations/${integrationId}`)}
              className="text-[13px] text-foreground/65 underline underline-offset-2"
            >
              Connector settings
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
