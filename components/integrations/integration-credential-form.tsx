"use client";

import { useEffect, useState } from "react";
import type { AdapterAuthField } from "@/lib/connectors/types";
import {
  getIntegrationAuthFieldsAction,
  testIntegrationConnectionAction,
  type TestConnectionResult,
} from "@/lib/integrations/actions";
import { userFacingError } from "@/lib/user-facing-errors";
import { SecretCredentialField } from "@/components/integrations/secret-credential-field";
import type { IntegrationKind, Role } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CheckCircle2, CircleAlert, PlugZap } from "lucide-react";

export function useIntegrationAuthFields(kind: IntegrationKind) {
  const [fields, setFields] = useState<AdapterAuthField[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void getIntegrationAuthFieldsAction(kind)
      .then((next) => {
        if (!cancelled) setFields(next);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [kind]);

  return { fields, loading };
}

export function IntegrationCredentialForm({
  kind,
  integrationId,
  role,
  actorId,
  config,
  onChange,
  serverConfigured,
  requireTestBeforeSubmit = false,
  onTestResult,
}: {
  kind: IntegrationKind;
  integrationId?: string;
  role: Role;
  actorId: string;
  config: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
  serverConfigured?: boolean;
  requireTestBeforeSubmit?: boolean;
  onTestResult?: (result: TestConnectionResult | null) => void;
}) {
  const { fields, loading } = useIntegrationAuthFields(kind);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestConnectionResult | null>(null);

  useEffect(() => {
    setTestResult(null);
    onTestResult?.(null);
  }, [kind, config, onTestResult]);

  async function runTest() {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await testIntegrationConnectionAction({
        role,
        actorId,
        kind,
        integrationId,
        config,
      });
      setTestResult(result);
      onTestResult?.(result);
    } catch (err) {
      const failure: TestConnectionResult = {
        ok: false,
        message: userFacingError(err, "connection_test"),
      };
      setTestResult(failure);
      onTestResult?.(failure);
    } finally {
      setTesting(false);
    }
  }

  if (loading) {
    return <p className="text-[13px] text-foreground/65">Loading credential fields…</p>;
  }

  return (
    <div className="space-y-3">
      {serverConfigured && (
        <p className="text-[12px] text-foreground/55">
          Credentials configured on server. Enter new values only to rotate.
        </p>
      )}
      {fields.map((field) => (
        <SecretCredentialField
          key={field.key}
          label={
            field.optional ? `${field.label} (optional)` : field.label
          }
          value={config[field.key] ?? ""}
          onChange={(v) => onChange({ ...config, [field.key]: v })}
          placeholder={field.helper ?? ""}
          kind={field.kind}
          helper={field.helper}
        />
      ))}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => void runTest()}
          disabled={testing}
          className="inline-flex items-center gap-1.5 rounded-full border border-[hsl(var(--brand-cyan))]/35 bg-[hsl(var(--brand-cyan))]/10 px-3 py-1.5 text-[13px] font-medium text-[hsl(var(--brand-cyan))] hover:bg-[hsl(var(--brand-cyan))]/15 disabled:opacity-60"
        >
          <PlugZap className={cn("h-3.5 w-3.5", testing && "animate-pulse")} />
          {testing ? "Testing…" : "Test connection"}
        </button>
        {requireTestBeforeSubmit && !testResult?.ok && (
          <span className="text-[12px] text-foreground/55">Test before connecting</span>
        )}
      </div>

      {testResult && (
        <div
          className={cn(
            "flex items-start gap-2 rounded-md border px-3 py-2 text-[13px]",
            testResult.ok
              ? "border-emerald-400/30 bg-emerald-400/5 text-emerald-200"
              : "border-amber-400/30 bg-amber-400/5 text-amber-100"
          )}
        >
          {testResult.ok ? (
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          ) : (
            <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          )}
          <span>{testResult.message}</span>
        </div>
      )}
    </div>
  );
}
