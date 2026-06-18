"use client";

import { useMemo, useState } from "react";
import { useWorkbenchListQuery } from "@/components/workbench/workbench-query-context";
import { filterWatchlists } from "@/lib/workbench-entity-search";
import { useEntitySearchInterpretation } from "@/lib/use-entity-search-interpretation";
import { useStore } from "@/lib/store";
import { parseWatchlistInput, watchlistMatches } from "@/lib/saved-searches";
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
import { PlusCircle, Trash2 } from "lucide-react";

export default function WatchlistsPage() {
  const watchlists = useStore((s) => s.watchlists);
  const indicators = useStore((s) => s.indicators);
  const addWatchlist = useStore((s) => s.addWatchlist);
  const removeWatchlist = useStore((s) => s.removeWatchlist);
  const currentUserId = useStore((s) => s.currentUserId);

  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [valuesRaw, setValuesRaw] = useState("");
  const listQuery = useWorkbenchListQuery();
  const { query: parsedQuery } = useEntitySearchInterpretation(listQuery, "/workbench/watchlists");
  const [visibleColumns, setVisibleColumns] = usePersistedWorkbenchColumns(WATCHLIST_LIST_COLUMNS);

  const parsedPreview = useMemo(() => parseWatchlistInput(valuesRaw), [valuesRaw]);
  const filtered = useMemo(
    () => filterWatchlists(watchlists, parsedQuery),
    [watchlists, parsedQuery]
  );

  const matchCountByWatchlist = useMemo(() => {
    const counts = new Map<string, number>();
    for (const wl of filtered) {
      counts.set(wl.id, watchlistMatches(wl, indicators).length);
    }
    return counts;
  }, [filtered, indicators]);

  const unmatchedCountByWatchlist = useMemo(() => {
    const counts = new Map<string, number>();
    for (const wl of filtered) {
      const matches = matchCountByWatchlist.get(wl.id) ?? 0;
      counts.set(wl.id, wl.values.length - matches);
    }
    return counts;
  }, [filtered, matchCountByWatchlist]);

  const { pageRows, safePage, totalPages, pageStart, pageEnd, setPage } = useWorkbenchListPage(
    filtered,
    `${listQuery}:${filtered.length}`
  );

  function handleCreate() {
    const trimmedName = name.trim();
    if (!trimmedName || parsedPreview.length === 0) return;
    addWatchlist({
      id: `wl_${Date.now()}`,
      name: trimmedName,
      description: description.trim() || undefined,
      values: parsedPreview,
      createdBy: currentUserId,
      createdAt: new Date().toISOString(),
    });
    setCreating(false);
    setName("");
    setDescription("");
    setValuesRaw("");
  }

  return (
    <div className="space-y-5">
      <WorkbenchEntityHeader
        title="Watchlists"
        tooltip="Curated IOC values you monitor across the inventory. A match means an indicator with the same value already exists — useful for tracking partner shares and gap analysis (watchlist hit with no internal observation)."
        filteredCount={filtered.length}
        totalCount={watchlists.length}
        noun="watchlists"
        listQuery={listQuery || undefined}
        toolbar={
          <>
            {!creating && (
              <button
                onClick={() => setCreating(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#D6D8D8]/30 bg-white/[0.03] px-3 text-[13px] text-[#D6D8D8] hover:border-[#D6D8D8]/60"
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
        <div className="max-w-xl space-y-3 rounded-xl border border-white/10 bg-card p-4">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Watchlist name"
            className="w-full rounded-md border border-white/10 bg-black/30 px-3 py-2 text-[14px] text-[#D6D8D8] focus:border-white/30 focus:outline-none"
          />
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description (optional)"
            className="w-full rounded-md border border-white/10 bg-black/30 px-3 py-2 text-[14px] text-[#D6D8D8] focus:border-white/30 focus:outline-none"
          />
          <textarea
            value={valuesRaw}
            onChange={(e) => setValuesRaw(e.target.value)}
            rows={6}
            placeholder={"One value per line — IPs, domains, hashes…\n203.0.113.1\nevil.example.com"}
            className="w-full rounded-md border border-white/10 bg-black/30 px-3 py-2 font-mono text-[13px] text-[#D6D8D8] focus:border-white/30 focus:outline-none"
          />
          <p className="text-[12px] text-[#D6D8D8]/65">
            {parsedPreview.length} value{parsedPreview.length === 1 ? "" : "s"} parsed
          </p>
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setCreating(false)}
              className="text-[13px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
            >
              Cancel
            </button>
            <button
              onClick={handleCreate}
              disabled={!name.trim() || parsedPreview.length === 0}
              className="rounded-full border border-[#D6D8D8]/30 px-3 py-1 text-[13px] text-[#D6D8D8] hover:border-[#D6D8D8]/60 disabled:opacity-40"
            >
              Create
            </button>
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-white/10 bg-card p-6 text-center text-[14px] text-[#D6D8D8]/70">
          {watchlists.length > 0 && listQuery
            ? `No watchlists match "${listQuery}". Try the search bar above.`
            : "No watchlists yet. Create one to track IOC values across your inventory."}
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
            matchCountByWatchlist={matchCountByWatchlist}
            unmatchedCountByWatchlist={unmatchedCountByWatchlist}
            onRemove={removeWatchlist}
          />
        </WorkbenchScrollTable>
      )}
    </div>
  );
}
