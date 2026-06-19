"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { getAdapter } from "@/lib/connectors/registry";
import {
  runIntegrationSyncAction,
  saveIntegrationAuthAction,
  type IntegrationSyncResult,
} from "@/lib/integrations/actions";
import { recommendedFirstConnector, sourceIdForKind } from "@/lib/integration-catalog";
import { syncInventoryForPull } from "@/lib/integration-bootstrap-iocs";
import { markOnboardingComplete } from "@/lib/onboarding";
import { ArrowLeft, ArrowRight, CheckCircle2, RefreshCw } from "lucide-react";

type Step = "welcome" | "credentials" | "sync" | "done";

export default function IntegrationSetupPage() {
  const router = useRouter();
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const addIntegration = useStore((s) => s.addIntegration);
  const ingestNormalizedClaims = useStore((s) => s.ingestNormalizedClaims);
  const indicators = useStore((s) => s.indicators);
  const entry = recommendedFirstConnector();
  const adapter = getAdapter(entry.kind)!;

  const [step, setStep] = useState<Step>("welcome");
  const [config, setConfig] = useState<Record<string, string>>({});
  const [integrationId, setIntegrationId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<IntegrationSyncResult | null>(null);

  async function runFirstSync(id: string) {
    setBusy(true);
    try {
      const hasCreds = Object.values(config).some((v) => v.trim());
      if (hasCreds) {
        await saveIntegrationAuthAction({
          role: user.role,
          integrationId: id,
          kind: entry.kind,
          config,
        });
      }

      const result = await runIntegrationSyncAction({
        role: user.role,
        actorId: user.id,
        integrationId: id,
        kind: entry.kind,
        inventoryIndicators: syncInventoryForPull(
          indicators.map((i) => ({ type: i.type, value: i.value })),
          entry.kind
        ),
      });

      if (result.claims?.length) {
        const persisted = ingestNormalizedClaims({
          integrationId: id,
          sourceId: sourceIdForKind(entry.kind),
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
      setStep("done");
      markOnboardingComplete();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-8">
      <Link
        href="/profile/integrations"
        className="inline-flex items-center gap-1.5 text-[14px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
      >
        <ArrowLeft className="h-3 w-3" />
        Connectors
      </Link>

      <header>
        <p className="text-[12px] uppercase tracking-[0.2em] text-[#D6D8D8]/55">First integration</p>
        <h2 className="mt-1 text-[20px] font-medium tracking-tight text-[#D6D8D8]">
          Get threat intel into your tenant
        </h2>
      </header>

      <ol className="flex gap-2 text-[11px] uppercase tracking-widest text-[#D6D8D8]/55">
        {(["welcome", "credentials", "sync", "done"] as Step[]).map((s, i) => (
          <li
            key={s}
            className={
              step === s
                ? "text-[hsl(var(--brand-cyan))]"
                : ["welcome", "credentials", "sync", "done"].indexOf(step) > i
                  ? "text-[#D6D8D8]/70"
                  : ""
            }
          >
            {i + 1}. {s}
          </li>
        ))}
      </ol>

      {step === "welcome" && (
        <section className="space-y-4 rounded-xl border border-white/10 bg-card p-6">
          <p className="text-[15px] leading-relaxed text-[#D6D8D8]/85">
            Your tenant starts empty — no indicators, cases, or feed data until you connect a
            source. We recommend starting with{" "}
            <strong className="font-medium text-[#D6D8D8]">{entry.displayName}</strong>: one API
            key, first sync in minutes.
          </p>
          <p className="text-[14px] text-[#D6D8D8]/70">
            Credentials are stored server-side. You&apos;ll paste an API key from the vendor portal,
            run one sync, and see indicators land in your inventory.
          </p>
          <button
            type="button"
            onClick={() => setStep("credentials")}
            className="inline-flex items-center gap-2 rounded-full border border-[#D6D8D8]/30 bg-white/[0.04] px-4 py-2 text-[14px] font-medium text-[#D6D8D8] hover:bg-white/[0.06]"
          >
            Continue
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </section>
      )}

      {step === "credentials" && (
        <section className="space-y-4 rounded-xl border border-white/10 bg-card p-6">
          <h3 className="text-[15px] font-medium text-[#D6D8D8]">{entry.displayName}</h3>
          <p className="text-[13px] text-[#D6D8D8]/70">
            Get an API key from your {entry.vendor} account, then paste it below.
          </p>
          <div className="space-y-3">
            {adapter.descriptor.authFields.map((field) => (
              <div key={field.key}>
                <label className="text-[11px] uppercase tracking-widest text-[#D6D8D8]/65">
                  {field.label}
                </label>
                <input
                  type={field.kind === "secret" ? "password" : "text"}
                  value={config[field.key] ?? ""}
                  onChange={(ev) => setConfig((c) => ({ ...c, [field.key]: ev.target.value }))}
                  className="mt-1 block w-full rounded-md border border-white/10 bg-black/30 px-2.5 py-1.5 text-[14px] font-mono text-[#D6D8D8] focus:border-white/30 focus:outline-none"
                />
              </div>
            ))}
          </div>
          <p className="text-[12px] text-[#D6D8D8]/55">
            No key yet? You can still run a fixture sync to preview the pipeline — leave fields
            blank.
          </p>
          <button
            type="button"
            onClick={() => {
              const hasCreds = Object.values(config).some((v) => v.trim());
              const integration = addIntegration({
                kind: entry.kind,
                authConfigured: hasCreds,
              });
              setIntegrationId(integration.id);
              setStep("sync");
            }}
            className="inline-flex items-center gap-2 rounded-full border border-[#D6D8D8]/30 px-4 py-2 text-[14px] font-medium text-[#D6D8D8]"
          >
            Save &amp; continue
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </section>
      )}

      {step === "sync" && integrationId && (
        <section className="space-y-4 rounded-xl border border-white/10 bg-card p-6">
          <h3 className="text-[15px] font-medium text-[#D6D8D8]">Run your first sync</h3>
          <p className="text-[13px] text-[#D6D8D8]/70">
            Pulls reputation and context from {entry.displayName} into your indicator inventory.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => runFirstSync(integrationId)}
            className="inline-flex items-center gap-2 rounded-md bg-[#D6D8D8] px-4 py-2 text-[14px] font-medium text-[#0F1523] disabled:opacity-50"
          >
            <RefreshCw className={"h-4 w-4 " + (busy ? "animate-spin" : "")} />
            {busy ? "Syncing…" : "Run sync now"}
          </button>
        </section>
      )}

      {step === "done" && summary && (
        <section className="space-y-4 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-6">
          <CheckCircle2 className="h-6 w-6 text-emerald-300" />
          <h3 className="text-[16px] font-medium text-[#D6D8D8]">First sync complete</h3>
          <p className="text-[14px] text-[#D6D8D8]/85">
            {summary.claimsReceived} claims · {summary.indicatorsCreated} new indicators ·{" "}
            {summary.indicatorsUpdated} updated
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/workbench/indicators"
              className="inline-flex items-center rounded-full border border-[#D6D8D8]/30 px-4 py-2 text-[14px] font-medium text-[#D6D8D8]"
            >
              View inventory
            </Link>
            <Link
              href="/dashboards"
              className="inline-flex items-center rounded-full border border-white/10 px-4 py-2 text-[14px] text-[#D6D8D8]/80"
            >
              Open live dashboard
            </Link>
            <button
              type="button"
              onClick={() => router.push(`/profile/integrations/${integrationId}`)}
              className="text-[13px] text-[#D6D8D8]/65 underline underline-offset-2"
            >
              Connector settings
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
