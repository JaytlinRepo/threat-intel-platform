"use client";

import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { ArrowLeft, ChevronRight, Download, Loader2, Pencil, Plus, Search, X } from "lucide-react";
import { ScoreChip } from "@/components/design-system";
import { LookupDetail } from "@/components/ide/lookup-detail";
import { LookupBulkUploadButton } from "@/components/ide/lookup-bulk-upload-button";
import { LookupSegmentSearchInput } from "@/components/ide/lookup-segment-search-input";
import type { BulkCollectionMutationResult, BulkResult } from "@/components/ide/ide-lookup-context";
import { exportBulkLookupCsv } from "@/lib/ide/bulk-lookup-export";
import {
  BULK_LOOKUP_MAX_SIZE,
  bulkCollectionDisplayTitle,
  firstBulkLookupRowWithSession,
  searchBulkLookupRows,
  sortBulkLookupRows,
  summarizeBulkLookupRows,
  type IdeBulkLookupSort,
} from "@/lib/ide/bulk-lookup";
import { cn } from "@/lib/utils";

function indicatorValueScrollsHorizontally(type: BulkResult["indicatorType"], value: string): boolean {
  if (type === "hash_sha256" || type === "hash_md5") return value.length > 24;
  if (type === "url") return value.length > 48;
  return value.length > 56;
}

const SORT_OPTIONS: { id: IdeBulkLookupSort; label: string }[] = [
  { id: "score", label: "Highest score" },
  { id: "line", label: "Input order" },
  { id: "value", label: "A–Z" },
];

export function LookupBulkResults({
  tabId,
  title,
  customTitle,
  results,
  onRename,
  onAdd,
}: {
  tabId: string;
  title: string;
  customTitle?: string;
  results: BulkResult[];
  onRename: (title: string) => void;
  onAdd: (raw: string) => Promise<BulkCollectionMutationResult>;
}) {
  const [sort, setSort] = useState<IdeBulkLookupSort>("score");
  const [listFilter, setListFilter] = useState("");
  const [addInput, setAddInput] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(customTitle ?? "");
  const [selectedLine, setSelectedLine] = useState<number | null>(null);
  const [mobileShowsDetail, setMobileShowsDetail] = useState(false);

  const filteredRows = useMemo(
    () => searchBulkLookupRows(results, listFilter),
    [results, listFilter]
  );
  const visibleRows = useMemo(() => sortBulkLookupRows(filteredRows, sort), [filteredRows, sort]);
  const summary = useMemo(() => summarizeBulkLookupRows(results), [results]);
  const hasEnrichedRow = useMemo(() => Boolean(firstBulkLookupRowWithSession(results)), [results]);
  const isLoading = summary.pending > 0;
  const filterActive = listFilter.trim().length > 0;

  const batchKey = useMemo(
    () => results.map((row) => `${row.line}:${row.value}`).join("|"),
    [results]
  );

  useEffect(() => {
    setListFilter("");
  }, [batchKey]);

  useEffect(() => {
    if (!isEditingTitle) {
      setTitleDraft(customTitle ?? "");
    }
  }, [customTitle, isEditingTitle, tabId]);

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
      // Only (re)initialize when the current selection no longer points at a
      // real row — preserve the analyst's pick across same-collection updates
      // (streaming resolution, add-to-collection), which replace the `results`
      // identity while keeping their chosen row present.
      const currentStillValid =
        selectedLine != null && results.some((row) => row.line === selectedLine);
      if (!currentStillValid) {
        setSelectedLine(initial.line);
        setMobileShowsDetail(false);
      }
      return;
    }
    if (results.length > 0) {
      setSelectedLine((current) => current ?? results[0]!.line);
    }
  }, [results, selectedLine]);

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

  function commitTitleRename() {
    setIsEditingTitle(false);
    onRename(titleDraft);
  }

  function handleTitleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      commitTitleRename();
    }
    if (event.key === "Escape") {
      setTitleDraft(customTitle ?? "");
      setIsEditingTitle(false);
    }
  }

  const collectionSegments = useMemo(
    () => results.map((row) => row.normalizedValue ?? row.value),
    [results]
  );

  async function submitAdd(raw: string) {
    const result = await onAdd(raw);
    if (result.ok) {
      setAddInput("");
      setAddError(null);
      return;
    }
    setAddError(result.message);
  }

  const atCollectionLimit = results.length >= BULK_LOOKUP_MAX_SIZE;
  const defaultTitle = bulkCollectionDisplayTitle(results.length);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="shrink-0 space-y-4 border-b border-white/[0.06] px-4 py-4 md:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            {isEditingTitle ? (
              <input
                type="text"
                value={titleDraft}
                onChange={(event) => setTitleDraft(event.target.value)}
                onBlur={commitTitleRename}
                onKeyDown={handleTitleKeyDown}
                autoFocus
                maxLength={80}
                placeholder={defaultTitle}
                aria-label="Collection name"
                className="w-full max-w-md rounded-md border border-foreground/20 bg-foreground/[0.04] dark:bg-black/20 px-2 py-1 text-[18px] font-medium text-foreground outline-none focus:border-foreground/30"
              />
            ) : (
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="truncate text-[18px] font-medium text-foreground">{title}</h2>
                <button
                  type="button"
                  onClick={() => {
                    setTitleDraft(customTitle ?? "");
                    setIsEditingTitle(true);
                  }}
                  aria-label="Rename collection"
                  className="shrink-0 rounded p-1 text-foreground/45 transition-colors hover:bg-foreground/[0.06] hover:text-foreground/80"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            <p className="text-[14px] text-foreground/70">
              {filterActive
                ? `${filteredRows.length} of ${results.length} indicators`
                : `${results.length} indicators`}
              {isLoading
                ? ` · fetching ${summary.succeeded + summary.failed} of ${summary.total}`
                : " · not saved"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => exportBulkLookupCsv(results)}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-md border border-foreground/15 px-3 py-1.5 text-[13px] text-foreground/85 transition-colors hover:bg-foreground/[0.06] hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>

        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <LookupSegmentSearchInput
              value={addInput}
              onChange={(next) => {
                setAddInput(next);
                if (addError) setAddError(null);
              }}
              onSubmit={submitAdd}
              excludeSegments={collectionSegments}
              disabled={atCollectionLimit}
              placeholder={
                atCollectionLimit
                  ? `List full (${BULK_LOOKUP_MAX_SIZE} indicators)`
                  : "Add indicators (comma-separated)…"
              }
              ariaLabel="Add indicators to this list"
              icon={<Plus className="h-3.5 w-3.5" />}
            />
          </div>
          <LookupBulkUploadButton
            compact
            disabled={atCollectionLimit}
            onValues={async (values) => {
              await submitAdd(values.join(", "));
            }}
            onError={setAddError}
          />
        </div>
        {addError && <p className="text-[12px] text-red-700 dark:text-red-200/85">{addError}</p>}

        <div className="flex flex-wrap items-center justify-end gap-3">
          <label className="flex items-center gap-2 text-[12px] text-foreground/60">
            Sort
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as IdeBulkLookupSort)}
              className="rounded-md border border-foreground/15 bg-foreground/[0.03] px-2 py-1 text-[12px] text-foreground/85 outline-none focus:border-foreground/25"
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
          <div className="shrink-0 border-b border-white/[0.06] px-3 py-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-foreground/45" />
              <input
                type="search"
                value={listFilter}
                onChange={(event) => setListFilter(event.target.value)}
                placeholder="Filter this batch…"
                aria-label="Filter indicators in this batch"
                className="w-full rounded-md border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 py-1.5 pl-8 pr-7 text-[13px] text-foreground outline-none transition-[border-color,background-color] duration-150 placeholder:text-foreground/45 focus:border-foreground/25 focus:bg-foreground/[0.05] dark:bg-black/30"
              />
              {listFilter && (
                <button
                  type="button"
                  onClick={() => setListFilter("")}
                  aria-label="Clear filter"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-foreground/55 hover:bg-foreground/[0.06] hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
          {visibleRows.length === 0 ? (
            <p className="px-4 py-8 text-center text-[13px] text-foreground/55">
              {filterActive ? "No indicators match this filter." : "No indicators in this batch."}
            </p>
          ) : (
            <ul className="min-h-0 flex-1 divide-y divide-foreground/[0.06] overflow-y-auto">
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
                className="mb-4 inline-flex items-center gap-1.5 text-[13px] text-foreground/70 transition-colors hover:text-foreground md:hidden"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to list
              </button>
              <LookupDetail session={selectedRow.session} />
            </div>
          ) : selectedRow?.pending ? (
            <div className="flex h-full items-center justify-center p-6">
              <div className="flex items-center gap-2 text-[14px] text-foreground/65">
                <Loader2 className="h-4 w-4 animate-spin" />
                Fetching {selectedRow.normalizedValue ?? selectedRow.value}…
              </div>
            </div>
          ) : (
            <div className="flex h-full items-center justify-center p-6 text-center">
              <p className="max-w-sm text-[14px] text-foreground/60">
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
  const scrollValue = indicatorValueScrollsHorizontally(row.indicatorType, displayValue);
  const pending = Boolean(row.pending);
  const failed = Boolean(row.error || (!row.session && !pending));

  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        disabled={failed}
        className={cn(
          "grid w-full grid-cols-[1.25rem_minmax(0,1fr)_auto] items-start gap-x-3 px-3 py-3 text-left transition-colors duration-150",
          selected ? "bg-foreground/[0.06] dark:bg-black/40" : "hover:bg-foreground/[0.03]",
          failed && "cursor-default opacity-80",
          pending && "cursor-default"
        )}
      >
        <span className="pt-0.5 font-mono text-[11px] tabular-nums text-foreground/45">
          {row.line}
        </span>

        <div className="min-w-0 space-y-1">
          {row.indicatorType && (
            <span className="block text-[10px] uppercase tracking-widest text-foreground/50">
              {row.indicatorType.replace(/_/g, " ")}
            </span>
          )}
          <div
            className={cn(
              "min-w-0",
              scrollValue && "overflow-x-auto overscroll-x-contain [-ms-overflow-style:none] [scrollbar-width:thin]"
            )}
          >
            <span
              className={cn(
                "block font-mono text-[12px] leading-snug text-foreground/90",
                scrollValue ? "w-max max-w-none whitespace-nowrap pr-1" : "truncate"
              )}
            >
              {displayValue}
            </span>
          </div>
          {failed ? (
            <p className="text-[12px] leading-relaxed text-red-700 dark:text-red-200/80">
              {row.error ?? "Lookup failed"}
            </p>
          ) : pending ? (
            <p className="flex items-center gap-1.5 text-[12px] text-foreground/55">
              <Loader2 className="h-3 w-3 animate-spin" />
              Fetching…
            </p>
          ) : (
            row.headline && (
              <p className="line-clamp-2 text-[12px] leading-relaxed text-foreground/65">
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
          {!failed && !pending && <ChevronRight className="h-3.5 w-3.5 text-foreground/35" />}
        </div>
      </button>
    </li>
  );
}
