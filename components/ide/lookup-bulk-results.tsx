"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ChevronRight, Download, Loader2 } from "lucide-react";
import { ScoreChip } from "@/components/design-system";
import { LookupDetail } from "@/components/ide/lookup-detail";
import type { BulkResult } from "@/components/ide/ide-lookup-context";
import { exportBulkLookupCsv } from "@/lib/ide/bulk-lookup-export";
import {
  firstBulkLookupRowWithSession,
  sortBulkLookupRows,
  summarizeBulkLookupRows,
  type IdeBulkLookupSort,
} from "@/lib/ide/bulk-lookup";
import { cn } from "@/lib/utils";
import {
  formatCompactIndicatorValue,
  indicatorValueNeedsCompactDisplay,
} from "@/lib/indicator-display";

const SORT_OPTIONS: { id: IdeBulkLookupSort; label: string }[] = [
  { id: "score", label: "Highest score" },
  { id: "line", label: "Input order" },
  { id: "value", label: "A–Z" },
];

export function LookupBulkResults({ results }: { results: BulkResult[] }) {
  const [sort, setSort] = useState<IdeBulkLookupSort>("score");
  const [selectedLine, setSelectedLine] = useState<number | null>(null);
  const [mobileShowsDetail, setMobileShowsDetail] = useState(false);

  const visibleRows = useMemo(() => sortBulkLookupRows(results, sort), [results, sort]);
  const summary = useMemo(() => summarizeBulkLookupRows(results), [results]);
  const hasEnrichedRow = useMemo(() => Boolean(firstBulkLookupRowWithSession(results)), [results]);
  const isLoading = summary.pending > 0;

  const selectedRow = useMemo(() => {
    if (selectedLine != null) {
      const match = visibleRows.find((row) => row.line === selectedLine);
      if (match) return match;
    }
    return firstBulkLookupRowWithSession(visibleRows);
  }, [visibleRows, selectedLine]);

  useEffect(() => {
    const initial = firstBulkLookupRowWithSession(results);
    if (initial) {
      setSelectedLine(initial.line);
      setMobileShowsDetail(false);
      return;
    }
    if (results.length > 0) {
      setSelectedLine((current) => current ?? results[0]!.line);
    }
  }, [results]);

  useEffect(() => {
    if (!selectedRow) {
      setMobileShowsDetail(false);
      return;
    }
    if (!visibleRows.some((row) => row.line === selectedRow.line)) {
      const fallback = firstBulkLookupRowWithSession(visibleRows);
      setSelectedLine(fallback?.line ?? null);
      setMobileShowsDetail(false);
    }
  }, [visibleRows, selectedRow]);

  function selectRow(line: number, hasSession: boolean) {
    setSelectedLine(line);
    if (hasSession) setMobileShowsDetail(true);
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="shrink-0 space-y-4 border-b border-white/[0.06] px-4 py-4 md:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-[18px] font-medium text-[#D6D8D8]">Bulk lookup</h2>
            <p className="mt-1 text-[14px] text-[#D6D8D8]/70">
              {results.length} indicators
              {isLoading
                ? ` · enriching ${summary.succeeded + summary.failed} of ${summary.total}`
                : null}
            </p>
          </div>
          <button
            type="button"
            onClick={() => exportBulkLookupCsv(results)}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-3 py-1.5 text-[13px] text-[#D6D8D8]/85 transition-colors hover:bg-white/[0.06] hover:text-[#D6D8D8] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <label className="flex items-center gap-2 text-[12px] text-[#D6D8D8]/60">
            Sort
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as IdeBulkLookupSort)}
              className="rounded-md border border-white/15 bg-white/[0.03] px-2 py-1 text-[12px] text-[#D6D8D8]/85 outline-none focus:border-white/25"
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside
          className={cn(
            "flex w-full shrink-0 flex-col border-r border-white/[0.06] md:w-[24rem] lg:w-[22rem] xl:w-96",
            mobileShowsDetail && "hidden md:flex"
          )}
        >
          {visibleRows.length === 0 ? (
            <p className="px-4 py-8 text-center text-[13px] text-[#D6D8D8]/55">
              No indicators in this batch.
            </p>
          ) : (
            <ul className="min-h-0 flex-1 divide-y divide-white/[0.06] overflow-y-auto">
              {visibleRows.map((row) => (
                <BulkResultListItem
                  key={`${row.line}-${row.value}`}
                  row={row}
                  selected={selectedRow?.line === row.line}
                  onSelect={() => selectRow(row.line, Boolean(row.session) && !row.pending)}
                />
              ))}
            </ul>
          )}
        </aside>

        <main
          className={cn(
            "min-w-0 flex-1 overflow-y-auto",
            !mobileShowsDetail && "hidden md:block"
          )}
        >
          {selectedRow?.session ? (
            <div className="p-4 md:p-6">
              <button
                type="button"
                onClick={() => setMobileShowsDetail(false)}
                className="mb-4 inline-flex items-center gap-1.5 text-[13px] text-[#D6D8D8]/70 transition-colors hover:text-[#D6D8D8] md:hidden"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to list
              </button>
              <LookupDetail session={selectedRow.session} />
            </div>
          ) : selectedRow?.pending ? (
            <div className="flex h-full items-center justify-center p-6">
              <div className="flex items-center gap-2 text-[14px] text-[#D6D8D8]/65">
                <Loader2 className="h-4 w-4 animate-spin" />
                Enriching {selectedRow.normalizedValue ?? selectedRow.value}…
              </div>
            </div>
          ) : (
            <div className="flex h-full items-center justify-center p-6 text-center">
              <p className="max-w-sm text-[14px] text-[#D6D8D8]/60">
                {!hasEnrichedRow
                  ? "No indicators looked up successfully in this batch."
                  : "Select an indicator from the list to review vendor findings here."}
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function BulkResultListItem({
  row,
  selected,
  onSelect,
}: {
  row: BulkResult;
  selected: boolean;
  onSelect: () => void;
}) {
  const displayValue = row.normalizedValue ?? row.value;
  const compactValue = formatCompactIndicatorValue(row.indicatorType, displayValue);
  const showFullValueOnHover = indicatorValueNeedsCompactDisplay(row.indicatorType, displayValue);
  const pending = Boolean(row.pending);
  const failed = Boolean(row.error || (!row.session && !pending));

  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        disabled={failed}
        title={showFullValueOnHover ? displayValue : undefined}
        className={cn(
          "grid w-full grid-cols-[1.25rem_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 px-3 py-3 text-left transition-colors duration-150",
          selected ? "bg-white/[0.06]" : "hover:bg-white/[0.03]",
          failed && "cursor-default opacity-80",
          pending && "cursor-default"
        )}
      >
        <span className="pt-0.5 font-mono text-[11px] tabular-nums text-[#D6D8D8]/45">
          {row.line}
        </span>

        <div className="min-w-0 space-y-1">
          {row.indicatorType && (
            <span className="text-[10px] uppercase tracking-widest text-[#D6D8D8]/50">
              {row.indicatorType.replace(/_/g, " ")}
            </span>
          )}
          <span className="block truncate font-mono text-[12px] leading-snug text-[#D6D8D8]/90">
            {compactValue}
          </span>
          {failed ? (
            <p className="text-[12px] leading-relaxed text-red-200/80">
              {row.error ?? "Lookup failed"}
            </p>
          ) : pending ? (
            <p className="flex items-center gap-1.5 text-[12px] text-[#D6D8D8]/55">
              <Loader2 className="h-3 w-3 animate-spin" />
              Enriching…
            </p>
          ) : (
            row.headline && (
              <p className="line-clamp-2 text-[12px] leading-relaxed text-[#D6D8D8]/65">
                {row.headline}
              </p>
            )
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
          {row.verdictChip && !failed && !pending && (
            <ScoreChip
              score={row.verdictChip.score}
              uncertaintyLow={row.verdictChip.uncertaintyLow}
              uncertaintyHigh={row.verdictChip.uncertaintyHigh}
              completeness={row.verdictChip.completeness}
              severity={row.verdictChip.severity}
              variant="compact"
            />
          )}
          {!failed && !pending && <ChevronRight className="h-3.5 w-3.5 text-[#D6D8D8]/35" />}
        </div>
      </button>
    </li>
  );
}
