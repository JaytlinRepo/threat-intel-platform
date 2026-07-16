"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { splunkResultColumns } from "@/lib/integrations/splunk-indicator-query";
import type { SplunkIndicatorQueryRow } from "@/lib/integrations/actions";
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
    return <p className="text-[12px] text-red-700 dark:text-red-300">{row.message}</p>;
  }

  if (row.rows.length === 0) {
    return <p className="text-[12px] text-foreground/60">No rows returned.</p>;
  }

  return (
    <div className="overflow-x-auto rounded-md border border-foreground/10">
      <table className="w-full min-w-[28rem] text-left text-[11px]">
        <thead>
          <tr className="border-b border-foreground/10 bg-foreground/[0.03]">
            {columns.map((col) => (
              <th
                key={col}
                className="px-2 py-1.5 font-medium uppercase tracking-wider text-foreground/55"
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {row.rows.map((resultRow, idx) => (
            <tr key={idx} className="border-b border-foreground/5 last:border-0">
              {columns.map((col) => (
                <td
                  key={col}
                  className="px-2 py-1.5 font-mono text-foreground/85 whitespace-nowrap"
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

export function SplunkQueryResultBlock({ row }: { row: SplunkIndicatorQueryRow }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-[13px] font-medium text-foreground">{row.integrationName}</span>
        {row.ok && (
          <>
            <span className="text-[12px] text-foreground/65">{row.message}</span>
            {row.dispositionOutcome && (
              <span className="text-[11px] text-foreground/65">
                · {dispositionLabel(row.dispositionOutcome)}
              </span>
            )}
            {row.lastObservedAt && (
              <span className="text-[11px] text-foreground/65">
                · {relativeTime(row.lastObservedAt)}
              </span>
            )}
            {row.fixture && (
              <span className="text-[11px] text-amber-800 dark:text-amber-200/70">· demo data</span>
            )}
            {row.truncated && (
              <span className="text-[11px] text-foreground/65">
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
            className="ml-auto inline-flex items-center gap-1 text-[12px] text-foreground/75 hover:text-foreground hover:underline underline-offset-2"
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
