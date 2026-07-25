"use client";

import { useState } from "react";
import type { AdapterAuthField } from "@/lib/connectors/types";
import type { TestConnectionResult } from "@/lib/integrations/test-connection";
import {
  savePlatformIntegrationAction,
  testPlatformIntegrationAction,
  type PlatformIntegrationVendor,
} from "@/lib/ops/platform-integration-actions";
import { SecretCredentialField } from "@/components/integrations/secret-credential-field";
import { OpsBoolStatusPill } from "@/components/ops/ops-detail-shared";
import { userFacingError } from "@/lib/user-facing-errors";
import { cn } from "@/lib/utils";
import { CheckCircle2, CircleAlert, ExternalLink, PlugZap, Save } from "lucide-react";

export function PlatformIntegrationVendorCard({
  vendor,
  userId,
  onSaved,
}: {
  vendor: PlatformIntegrationVendor;
  userId: string;
  onSaved: () => void;
}) {
  const [config, setConfig] = useState<Record<string, string>>({});
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<TestConnectionResult | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  function onFieldChange(key: string, value: string) {
    setConfig((prev) => ({ ...prev, [key]: value }));
    setTestResult(null);
    setSaveError(null);
  }

  async function runTest() {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await testPlatformIntegrationAction({
        userId,
        kind: vendor.kind,
        config,
      });
      setTestResult(result);
    } catch (err) {
      setTestResult({
        ok: false,
        message: userFacingError(err, "connection_test"),
      });
    } finally {
      setTesting(false);
    }
  }

  async function runSave() {
    setSaving(true);
    setSaveError(null);
    try {
      await savePlatformIntegrationAction({
        userId,
        kind: vendor.kind,
        config,
      });
      setConfig({});
      onSaved();
    } catch (err) {
      setSaveError(userFacingError(err, "save_credentials"));
    } finally {
      setSaving(false);
    }
  }

  const hasDraft = Object.values(config).some((v) => v.trim().length > 0);

  return (
    <article className="rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-[16px] font-medium text-foreground">{vendor.displayName}</h3>
          <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-foreground/70">
            {vendor.blurb}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <OpsBoolStatusPill
            ok={vendor.configured}
            label={vendor.configured ? "Active" : "Not configured"}
          />
          {vendor.configuredViaEnv && (
            <span className="rounded-full border border-foreground/10 px-2 py-0.5 text-[11px] text-foreground/65">
              deployment env
            </span>
          )}
          {vendor.configuredViaVault && (
            <span className="rounded-full border border-foreground/10 px-2 py-0.5 text-[11px] text-foreground/65">
              saved in vault
            </span>
          )}
        </div>
      </div>

      {vendor.signupUrl && (
        <a
          href={vendor.signupUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex items-center gap-1.5 text-[13px] text-[hsl(var(--brand-cyan))] hover:underline"
        >
          Get API key
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      )}

      <div className="mt-4 space-y-3">
        {vendor.configured && !hasDraft && (
          <p className="text-[12px] text-foreground/55">
            Credentials are configured. Enter new values only to rotate.
          </p>
        )}
        {vendor.fields.map((field) => (
          <PlatformIntegrationField
            key={field.key}
            field={field}
            value={config[field.key] ?? ""}
            onChange={(v) => onFieldChange(field.key, v)}
            placeholder={
              vendor.maskedConfig[field.key] !== undefined && vendor.configured
                ? "••••••••  (leave blank to keep)"
                : field.helper ?? ""
            }
          />
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void runTest()}
          disabled={testing || (!hasDraft && !vendor.configured)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md border border-foreground/15 px-3 py-1.5 text-[13px]",
            "text-foreground hover:bg-foreground/[0.04] disabled:opacity-50"
          )}
        >
          <PlugZap className="h-3.5 w-3.5" />
          {testing ? "Testing…" : "Test connection"}
        </button>
        <button
          type="button"
          onClick={() => void runSave()}
          disabled={saving || !hasDraft}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md bg-foreground/[0.08] px-3 py-1.5 text-[13px]",
            "text-foreground hover:bg-foreground/[0.12] disabled:opacity-50"
          )}
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? "Saving…" : "Save credentials"}
        </button>
      </div>

      {testResult && (
        <p
          className={cn(
            "mt-3 flex items-start gap-2 text-[13px]",
            testResult.ok ? "text-emerald-300/90" : "text-red-700 dark:text-red-300/90"
          )}
        >
          {testResult.ok ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          {testResult.message}
        </p>
      )}
      {saveError && (
        <p className="mt-3 text-[13px] text-red-700 dark:text-red-300/90">{saveError}</p>
      )}
    </article>
  );
}

function PlatformIntegrationField({
  field,
  value,
  onChange,
  placeholder,
}: {
  field: AdapterAuthField;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <SecretCredentialField
      label={field.optional ? `${field.label} (optional)` : field.label}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      kind={field.kind}
      helper={field.helper}
    />
  );
}
