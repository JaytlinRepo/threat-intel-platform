"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useWorkbenchListQuery } from "@/components/workbench/workbench-query-context";
import { filterWatchlists } from "@/lib/workbench-entity-search";
import { useEntitySearchInterpretation } from "@/lib/use-entity-search-interpretation";
import { useStore, useSourcesMap } from "@/lib/store";
import {
  isQueryWatchlist,
  parseWatchlistInput,
  visibleByScope,
  watchlistMatches,
} from "@/lib/saved-searches";
import { watchlistNewMatches, watchlistQueryMatches } from "@/lib/watchlist-alerts";
import { WATCHLIST_LIST_COLUMNS } from "@/lib/workbench-entity-columns";
import {
  WorkbenchEntityHeader,
  WorkbenchEntityToolbar,
} from "@/components/workbench/workbench-entity-header";
import { WatchlistsListTable } from "@/components/workbench/workbench-entity-tables";
import { usePersistedWorkbenchColumns } from "@/components/workbench/use-persisted-workbench-columns";
import { useWorkbenchListPage } from "@/components/workbench/use-workbench-list-page";
import {
  WorkbenchListPagination,
  WorkbenchScrollTable,
} from "@/components/workbench/workbench-list-table";
import { PlusCircle } from "lucide-react";

type CreateMode = "values" | "search";

export default function WatchlistsPage() {
  const watchlists = useStore((s) => s.watchlists);
  const savedSearches = useStore((s) => s.savedSearches);
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const sourcesById = useSourcesMap();
  const addWatchlist = useStore((s) => s.addWatchlist);
  const removeWatchlist = useStore((s) => s.removeWatchlist);
  const acknowledgeWatchlist = useStore((s) => s.acknowledgeWatchlist);
  const currentUserId = useStore((s) => s.currentUserId);

  const [creating, setCreating] = useState(false);
  const [createMode, setCreateMode] = useState<CreateMode>("values");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [valuesRaw, setValuesRaw] = useState("");
  const [savedSearchId, setSavedSearchId] = useState("");
  const [matchThresholdScore, setMatchThresholdScore] = useState("500");
  const [scope, setScope] = useState<"personal" | "team">("personal");

  const listQuery = useWorkbenchListQuery();
  const { query: parsedQuery } = useEntitySearchInterpretation(listQuery, "/workbench/watchlists");
  const [visibleColumns, setVisibleColumns] = usePersistedWorkbenchColumns(WATCHLIST_LIST_COLUMNS);

  const visibleWatchlists = useMemo(
    () => visibleByScope(watchlists, currentUserId),
    [watchlists, currentUserId]
  );
  const visibleSavedSearches = useMemo(
    () => visibleByScope(savedSearches, currentUserId),
    [savedSearches, currentUserId]
  );

  const parsedPreview = useMemo(() => parseWatchlistInput(valuesRaw), [valuesRaw]);
  const filtered = useMemo(
    () => filterWatchlists(visibleWatchlists, parsedQuery),
    [visibleWatchlists, parsedQuery]
  );

  const matchCountByWatchlist = useMemo(() => {
    const counts = new Map<string, number>();
    for (const watchlist of filtered) {
      counts.set(
        watchlist.id,
        isQueryWatchlist(watchlist)
          ? watchlistQueryMatches(
              watchlist,
              indicators,
              evidence,
              sourcesById,
              savedSearches
            ).length
          : watchlistMatches(watchlist, indicators).length
      );
    }
    return counts;
  }, [filtered, indicators, evidence, sourcesById, savedSearches]);

  const newMatchCountByWatchlist = useMemo(() => {
    const counts = new Map<string, number>();
    for (const watchlist of filtered) {
      if (!isQueryWatchlist(watchlist)) {
        counts.set(watchlist.id, 0);
        continue;
      }
      counts.set(
        watchlist.id,
        watchlistNewMatches(
          watchlist,
          indicators,
          evidence,
          sourcesById,
          savedSearches
        ).length
      );
    }
    return counts;
  }, [filtered, indicators, evidence, sourcesById, savedSearches]);

  const unmatchedCountByWatchlist = useMemo(() => {
    const counts = new Map<string, number>();
    for (const watchlist of filtered) {
      if (isQueryWatchlist(watchlist)) {
        counts.set(watchlist.id, 0);
        continue;
      }
      const matches = matchCountByWatchlist.get(watchlist.id) ?? 0;
      counts.set(watchlist.id, watchlist.values.length - matches);
    }
    return counts;
  }, [filtered, matchCountByWatchlist]);

  const { pageRows, safePage, totalPages, pageStart, pageEnd, setPage } = useWorkbenchListPage(
    filtered,
    `${listQuery}:${filtered.length}`
  );

  function handleCreate() {
    const trimmedName = name.trim();
    if (!trimmedName) return;

    if (createMode === "search") {
      const saved = visibleSavedSearches.find((entry) => entry.id === savedSearchId);
      if (!saved) return;
      const threshold = Number(matchThresholdScore);
      addWatchlist({
        id: `wl_${Date.now()}`,
        name: trimmedName,
        description: description.trim() || undefined,
        scope,
        values: [],
        query: saved.query,
        naturalLanguage: saved.naturalLanguage,
        savedSearchId: saved.id,
        matchThresholdScore: Number.isFinite(threshold) ? threshold : 500,
        createdBy: currentUserId,
        createdAt: new Date().toISOString(),
      });
    } else {
      if (parsedPreview.length === 0) return;
      addWatchlist({
        id: `wl_${Date.now()}`,
        name: trimmedName,
        description: description.trim() || undefined,
        scope,
        values: parsedPreview,
        createdBy: currentUserId,
        createdAt: new Date().toISOString(),
      });
    }

    setCreating(false);
    setName("");
    setDescription("");
    setValuesRaw("");
    setSavedSearchId("");
    setMatchThresholdScore("500");
    setScope("personal");
  }

  return (
    <div className="space-y-5">
      <WorkbenchEntityHeader
        title="Watchlists"
        tooltip="Monitor IOC value lists or saved-search alerts. Query watchlists with new matches surface on Live activity."
        filteredCount={filtered.length}
        totalCount={visibleWatchlists.length}
        noun="watchlists"
        listQuery={listQuery || undefined}
        toolbar={
          <>
            {!creating && (
              <button
                onClick={() => setCreating(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-foreground/30 bg-foreground/[0.03] px-3 text-[13px] text-foreground hover:border-foreground/60"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                New watchlist
              </button>
            )}
            <WorkbenchEntityToolbar
              store={WATCHLIST_LIST_COLUMNS}
              visibleColumns={visibleColumns}
              onColumnsChange={setVisibleColumns}
            />
          </>
        }
      />

      {creating && (
        <div className="max-w-xl space-y-3 rounded-xl border border-foreground/10 bg-card p-4">
          <div className="flex flex-wrap gap-2">
            {(["values", "search"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setCreateMode(mode)}
                className={
                  "rounded-full border px-3 py-1 text-[12px] " +
                  (createMode === mode
                    ? "border-foreground/60 bg-foreground/[0.06] dark:bg-black/40 text-foreground"
                    : "border-foreground/10 text-foreground/70 hover:border-foreground/20")
                }
              >
                {mode === "values" ? "IOC values" : "Saved search alert"}
              </button>
            ))}
          </div>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Watchlist name"
            className="w-full rounded-md border border-foreground/10 bg-foreground/[0.05] dark:bg-black/30 px-3 py-2 text-[14px] text-foreground focus:border-foreground/30 focus:outline-none"
          />
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description (optional)"
            className="w-full rounded-md border border-foreground/10 bg-foreground/[0.05] dark:bg-black/30 px-3 py-2 text-[14px] text-foreground focus:border-foreground/30 focus:outline-none"
          />
          <div className="flex items-center gap-2 text-[13px] text-foreground/70">
            <span>Scope</span>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as "personal" | "team")}
              className="rounded-md border border-foreground/10 bg-foreground/[0.05] dark:bg-black/30 px-2 py-1 text-[13px] text-foreground"
            >
              <option value="personal">Personal</option>
              <option value="team">Team</option>
            </select>
          </div>
          {createMode === "search" ? (
            <>
              <select
                value={savedSearchId}
                onChange={(e) => setSavedSearchId(e.target.value)}
                className="w-full rounded-md border border-foreground/10 bg-foreground/[0.05] dark:bg-black/30 px-3 py-2 text-[14px] text-foreground"
              >
                <option value="">Select saved search…</option>
                {visibleSavedSearches.map((saved) => (
                  <option key={saved.id} value={saved.id}>
                    {saved.name}
                  </option>
                ))}
              </select>
              <label className="block text-[13px] text-foreground/70">
                Score floor
                <input
                  value={matchThresholdScore}
                  onChange={(e) => setMatchThresholdScore(e.target.value)}
                  type="number"
                  min={0}
                  max={1000}
                  className="mt-1 w-full rounded-md border border-foreground/10 bg-foreground/[0.05] dark:bg-black/30 px-3 py-2 font-mono text-[14px] text-foreground"
                />
              </label>
              <p className="text-[12px] text-foreground/65">
                New matches appear on{" "}
                <Link href="/dashboards?view=live" className="underline hover:text-foreground">
                  Live activity
                </Link>
                .
              </p>
            </>
          ) : (
            <>
              <textarea
                value={valuesRaw}
                onChange={(e) => setValuesRaw(e.target.value)}
                rows={6}
                placeholder={"One value per line — IPs, domains, hashes…\n203.0.113.1\nevil.example.com"}
                className="w-full rounded-md border border-foreground/10 bg-foreground/[0.05] dark:bg-black/30 px-3 py-2 font-mono text-[13px] text-foreground focus:border-foreground/30 focus:outline-none"
              />
              <p className="text-[12px] text-foreground/65">
                {parsedPreview.length} value{parsedPreview.length === 1 ? "" : "s"} parsed
              </p>
            </>
          )}
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setCreating(false)}
              className="text-[13px] text-foreground/70 hover:text-foreground"
            >
              Cancel
            </button>
            <button
              onClick={handleCreate}
              disabled={
                !name.trim() ||
                (createMode === "values" ? parsedPreview.length === 0 : !savedSearchId)
              }
              className="rounded-full border border-foreground/30 px-3 py-1 text-[13px] text-foreground hover:border-foreground/60 disabled:opacity-40"
            >
              Create
            </button>
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-foreground/10 bg-card p-6 text-center text-[14px] text-foreground/70">
          {visibleWatchlists.length > 0 && listQuery
            ? `No watchlists match "${listQuery}". Try the search bar above.`
            : "No watchlists yet. Create one to track IOC values or saved-search alerts."}
        </div>
      ) : (
        <WorkbenchScrollTable
          footer={
            <WorkbenchListPagination
              total={filtered.length}
              pageStart={pageStart}
              pageEnd={pageEnd}
              safePage={safePage}
              totalPages={totalPages}
              onPageChange={setPage}
            />
          }
        >
          <WatchlistsListTable
            rows={pageRows}
            visibleColumns={visibleColumns}
            savedSearches={savedSearches}
            matchCountByWatchlist={matchCountByWatchlist}
            newMatchCountByWatchlist={newMatchCountByWatchlist}
            unmatchedCountByWatchlist={unmatchedCountByWatchlist}
            onRemove={removeWatchlist}
            onAcknowledge={acknowledgeWatchlist}
          />
        </WorkbenchScrollTable>
      )}
    </div>
  );
}
