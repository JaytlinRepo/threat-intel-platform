"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ExternalLink, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  getIntegrationConfiguredAction,
  querySplunkForIndicatorAction,
  type SplunkIndicatorQueryRow,
} from "@/lib/integrations/actions";
import { buildIndicatorSplQuery, splunkResultColumns } from "@/lib/integrations/splunk-indicator-query";
import { useStore } from "@/lib/store";
import { can } from "@/lib/rbac";
import type { Indicator, Integration, Role } from "@/lib/types";
import { relativeTime } from "@/lib/utils";

function dispositionLabel(outcome?: string): string {
  switch (outcome) {
    case "blocked":
      return "Blocked";
    case "bypassed":
      return "Bypassed";
    case "no_encounter":
      return "No encounter";
    case "pending":
      return "Pending";
    case "false_positive":
      return "False positive";
    default:
      return outcome?.replace(/_/g, " ") ?? "—";
  }
}

function formatCell(value: string | undefined): string {
  if (!value) return "—";
  if (/^\d{4}-\d{2}-\d{2}T/.test(value)) {
    try {
      return relativeTime(value);
    } catch {
      return value;
    }
  }
  if (value.length > 48) return `${value.slice(0, 44)}…`;
  return value;
}

function SplunkResultsTable({ row }: { row: SplunkIndicatorQueryRow }) {
  const columns = useMemo(() => splunkResultColumns(row.rows), [row.rows]);

  if (!row.ok) {
    return <p className="text-[12px] text-red-300">{row.message}</p>;
  }

  if (row.rows.length === 0) {
    return <p className="text-[12px] text-[#D6D8D8]/60">No rows returned.</p>;
  }

  return (
    <div className="overflow-x-auto rounded-md border border-white/10">
      <table className="w-full min-w-[28rem] text-left text-[11px]">
        <thead>
          <tr className="border-b border-white/10 bg-white/[0.03]">
            {columns.map((col) => (
              <th
                key={col}
                className="px-2 py-1.5 font-medium uppercase tracking-wider text-[#D6D8D8]/55"
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {row.rows.map((resultRow, idx) => (
            <tr key={idx} className="border-b border-white/5 last:border-0">
              {columns.map((col) => (
                <td
                  key={col}
                  className="px-2 py-1.5 font-mono text-[#D6D8D8]/85 whitespace-nowrap"
                >
                  {formatCell(resultRow[col])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SplunkResultBlock({ row }: { row: SplunkIndicatorQueryRow }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-[13px] font-medium text-[#D6D8D8]">{row.integrationName}</span>
        {row.ok && (
          <>
            <span className="text-[12px] text-[#D6D8D8]/65">{row.message}</span>
            {row.dispositionOutcome && (
              <span className="text-[11px] text-[#D6D8D8]/50">
                · {dispositionLabel(row.dispositionOutcome)}
              </span>
            )}
            {row.lastObservedAt && (
              <span className="text-[11px] text-[#D6D8D8]/50">
                · {relativeTime(row.lastObservedAt)}
              </span>
            )}
            {row.fixture && (
              <span className="text-[11px] text-amber-200/70">· demo data</span>
            )}
            {row.truncated && (
              <span className="text-[11px] text-[#D6D8D8]/50">
                · showing first {row.rows.length} of {row.rowCount}
              </span>
            )}
          </>
        )}
        {row.splunkWebUrl && !row.fixture && (
          <a
            href={row.splunkWebUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto inline-flex items-center gap-1 text-[12px] text-[#D6D8D8]/75 hover:text-[#D6D8D8] hover:underline underline-offset-2"
          >
            Open in Splunk
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
      <SplunkResultsTable row={row} />
    </div>
  );
}

export function splunkIntegrationsForQuery(integrations: Integration[]): Integration[] {
  return integrations.filter(
    (i) => i.kind === "splunk_es" && i.authConfigured && i.status !== "paused"
  );
}

export function showSplunkQueryTab(role: Role, integrations: Integration[]): boolean {
  return can(role, "indicator.read") && splunkIntegrationsForQuery(integrations).length > 0;
}

export function IndicatorSplunkQueryTab({
  indicator,
  role,
  actorId,
}: {
  indicator: Indicator;
  role: Role;
  actorId: string;
}) {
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
      setError(err instanceof Error ? err.message : "Splunk query failed.");
      setResults(null);
    } finally {
      setLoading(false);
    }
  }

  const primaryIntegration = splunkIntegrations[0];

  return (
    <div className="space-y-4 pt-1">
      {liveConfigured === false && (
        <div className="rounded-lg border border-amber-200/25 bg-amber-200/5 px-3 py-2.5 text-[13px] text-[#D6D8D8]/85">
          <span className="font-medium text-amber-200/90">Demo mode.</span> Search API
          credentials are not saved on the server yet — runs return sample rows.{" "}
          {primaryIntegration && (
            <Link
              href={`/profile/integrations/${primaryIntegration.id}`}
              className="text-[#D6D8D8] underline underline-offset-2 hover:text-white"
            >
              Configure Splunk ES
            </Link>
          )}{" "}
          to query your environment.
        </div>
      )}
      {liveConfigured === true && (
        <div className="rounded-lg border border-emerald-400/20 bg-emerald-400/5 px-3 py-2.5 text-[13px] text-[#D6D8D8]/85">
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
            className="text-[11px] uppercase tracking-widest text-[#D6D8D8]/55"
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
          className="font-mono text-[12px] leading-relaxed resize-y min-h-[6rem] bg-black/30 border-white/10"
          placeholder="search index=notable ..."
        />
        <p className="text-[11px] text-[#D6D8D8]/50">
          Pre-filled for this IOC. Edit the SPL, then run — results appear below.
        </p>
      </div>

      {error && <p className="text-[12px] text-red-300">{error}</p>}

      {results?.map((row) => (
        <SplunkResultBlock key={row.integrationId} row={row} />
      ))}

      {!results && !loading && !error && (
        <p className="text-[12px] text-[#D6D8D8]/50">
          Run search to load Splunk results for <span className="font-mono">{indicator.value}</span>.
        </p>
      )}
    </div>
  );
}
