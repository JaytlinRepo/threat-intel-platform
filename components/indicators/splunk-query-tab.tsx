"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { SplunkQueryResultBlock } from "@/components/indicators/splunk-query-results";
import {
  getIntegrationConfiguredAction,
  querySplunkForIndicatorAction,
  type SplunkIndicatorQueryRow,
} from "@/lib/integrations/actions";
import { userFacingError } from "@/lib/user-facing-errors";
import { buildIndicatorSplQuery } from "@/lib/integrations/splunk-indicator-query";
import {
  showSplunkQueryTab,
  splunkIntegrationsForQuery,
} from "@/lib/integrations/splunk-tab-visibility";
import { useStore } from "@/lib/store";
import type { Indicator, Role } from "@/lib/types";
import { useIsAdmin } from "@/components/profile/use-current-user";

export { showSplunkQueryTab, splunkIntegrationsForQuery } from "@/lib/integrations/splunk-tab-visibility";

export function IndicatorSplunkQueryTab({
  indicator,
  role,
  actorId,
}: {
  indicator: Indicator;
  role: Role;
  actorId: string;
}) {
  const isAdmin = useIsAdmin();
  const integrations = useStore((s) => s.integrations);
  const currentTenantId = useStore((s) => s.currentTenantId);

  const splunkIntegrations = useMemo(
    () => splunkIntegrationsForQuery(integrations),
    [integrations]
  );

  const defaultSpl = useMemo(
    () => buildIndicatorSplQuery({ type: indicator.type, value: indicator.value }),
    [indicator.type, indicator.value]
  );

  const [spl, setSpl] = useState(defaultSpl);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SplunkIndicatorQueryRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [liveConfigured, setLiveConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    setSpl(defaultSpl);
    setResults(null);
    setError(null);
  }, [defaultSpl, indicator.id]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const primary = splunkIntegrations[0];
      if (!primary) {
        setLiveConfigured(null);
        return;
      }
      try {
        const configured = await getIntegrationConfiguredAction({
          role,
          actorId,
          kind: "splunk_es",
          integrationId: primary.id,
        });
        if (!cancelled) setLiveConfigured(configured);
      } catch {
        if (!cancelled) setLiveConfigured(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [actorId, role, splunkIntegrations]);

  if (!showSplunkQueryTab(role, integrations)) {
    return null;
  }

  async function runQuery() {
    const trimmed = spl.trim();
    if (!trimmed) {
      setError("Enter a Splunk search.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const rows = await querySplunkForIndicatorAction({
        role,
        actorId,
        tenantId: currentTenantId,
        indicator: { type: indicator.type, value: indicator.value },
        splQuery: trimmed,
        integrations: splunkIntegrations.map((i) => ({
          id: i.id,
          displayName: i.displayName,
          kind: i.kind,
          workspaceId: i.workspaceId,
          authConfigured: i.authConfigured,
          status: i.status,
        })),
      });
      setResults(rows);
    } catch (err) {
      setError(userFacingError(err, "splunk"));
      setResults(null);
    } finally {
      setLoading(false);
    }
  }

  const primaryIntegration = splunkIntegrations[0];
  const splunkIntegrated = splunkIntegrations.length > 0;

  return (
    <div className="space-y-4 pt-1">
      {(!splunkIntegrated || liveConfigured === false) && (
        <div className="rounded-lg border border-amber-200/25 bg-amber-200/5 px-3 py-2.5 text-[13px] text-foreground/85">
          <span className="font-medium text-amber-900 dark:text-amber-200/90">Demo mode.</span>{" "}
          {splunkIntegrated
            ? "Search API credentials are not saved on the server yet — runs return sample rows."
            : "Splunk ES is not connected yet — runs return sample rows."}{" "}
          {isAdmin ? (
            <Link
              href={
                primaryIntegration
                  ? `/profile/integrations/${primaryIntegration.id}`
                  : "/profile/integrations"
              }
              className="text-foreground underline underline-offset-2 hover:text-foreground"
            >
              {splunkIntegrated ? "Configure Splunk ES" : "Connect Splunk ES"}
            </Link>
          ) : (
            <span>Ask your tenant admin to connect Splunk ES.</span>
          )}{" "}
          to query your environment.
        </div>
      )}
      {liveConfigured === true && (
        <div className="rounded-lg border border-emerald-400/20 bg-emerald-400/5 px-3 py-2.5 text-[13px] text-foreground/85">
          <span className="font-medium text-emerald-300/90">Live search.</span> Queries run
          against{" "}
          {splunkIntegrations.length === 1
            ? primaryIntegration?.displayName
            : `${splunkIntegrations.length} Splunk ES connectors`}{" "}
          using your saved Search API credentials.
        </div>
      )}

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={`splunk-spl-${indicator.id}`}
            className="text-[11px] uppercase tracking-widest text-foreground/55"
          >
            SPL search
          </label>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-7 text-[12px]"
            disabled={loading}
            onClick={() => void runQuery()}
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Search className="h-3.5 w-3.5" />
            )}
            Run search
          </Button>
        </div>
        <Textarea
          id={`splunk-spl-${indicator.id}`}
          value={spl}
          onChange={(e) => setSpl(e.target.value)}
          rows={5}
          spellCheck={false}
          className="font-mono text-[12px] leading-relaxed resize-y min-h-[6rem] bg-foreground/[0.05] dark:bg-black/30 border-foreground/10"
          placeholder="search index=notable ..."
        />
        <p className="text-[11px] text-foreground/65">
          Pre-filled for this IOC. Edit the SPL, then run — results appear below.
        </p>
      </div>

      {error && <p className="text-[12px] text-red-700 dark:text-red-300">{error}</p>}

      {results?.map((row) => (
        <SplunkQueryResultBlock key={row.integrationId} row={row} />
      ))}

      {!results && !loading && !error && (
        <p className="text-[12px] text-foreground/65">
          Run search to load Splunk results for <span className="font-mono">{indicator.value}</span>.
        </p>
      )}
    </div>
  );
}
