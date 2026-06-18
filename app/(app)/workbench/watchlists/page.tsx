"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { EntityLink } from "@/components/shell/entity-overlay";
import { useWorkbenchListQuery } from "@/components/workbench/workbench-query-context";
import { filterWatchlists } from "@/lib/workbench-entity-search";
import { useEntitySearchInterpretation } from "@/lib/use-entity-search-interpretation";
import { useStore } from "@/lib/store";
import { parseWatchlistInput, watchlistMatches, normalizeWatchlistValue } from "@/lib/saved-searches";
import type { Watchlist } from "@/lib/types";
import { relativeTime } from "@/lib/utils";
import { Eye, PlusCircle, Trash2 } from "lucide-react";
import { TooltipInfo } from "@/components/ui/tooltip-info";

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

  const parsedPreview = useMemo(() => parseWatchlistInput(valuesRaw), [valuesRaw]);
  const filtered = useMemo(
    () => filterWatchlists(watchlists, parsedQuery),
    [watchlists, parsedQuery]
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
    <div className="space-y-6">
      <header className="space-y-1.5 max-w-2xl">
        <div className="flex items-center gap-2">
          <h2 className="text-[20px] font-medium text-[#D6D8D8]">Watchlists</h2>
          <TooltipInfo>
            Curated IOC values you monitor across the inventory. A match means an indicator
            with the same value already exists — useful for tracking partner shares and gap
            analysis (watchlist hit with no internal observation).
          </TooltipInfo>
        </div>
        <p className="text-[13px] text-[#D6D8D8]/70">
          Paste values to track; we match against your indicator inventory.
          {listQuery && (
            <span className="text-[#D6D8D8]/65">
              {" "}
              · <span className="font-mono tabular-nums text-[#D6D8D8]">{filtered.length}</span> of{" "}
              <span className="font-mono tabular-nums text-[#D6D8D8]">{watchlists.length}</span>{" "}
              matching &ldquo;{listQuery}&rdquo;
            </span>
          )}
        </p>
      </header>

      <div className="flex items-center justify-between">
        <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
          {filtered.length} watchlist{filtered.length === 1 ? "" : "s"}
          {listQuery ? " shown" : ""}
        </div>
        {!creating && (
          <button
            onClick={() => setCreating(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#D6D8D8]/30 bg-white/[0.03] px-3 py-1.5 text-[13px] text-[#D6D8D8] hover:border-[#D6D8D8]/60"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            New watchlist
          </button>
        )}
      </div>

      {creating && (
        <div className="rounded-xl border border-white/10 bg-card p-4 space-y-3 max-w-xl">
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

      <div className="space-y-4">
        {filtered.map((wl) => (
          <WatchlistCard
            key={wl.id}
            watchlist={wl}
            matches={watchlistMatches(wl, indicators)}
            onRemove={() => removeWatchlist(wl.id)}
          />
        ))}
        {filtered.length === 0 && watchlists.length > 0 && listQuery && (
          <div className="rounded-xl border border-white/10 bg-card p-6 text-center text-[14px] text-[#D6D8D8]/70">
            No watchlists match &ldquo;{listQuery}&rdquo;. Try the search bar above.
          </div>
        )}
      </div>
    </div>
  );
}

function WatchlistCard({
  watchlist,
  matches,
  onRemove,
}: {
  watchlist: Watchlist;
  matches: ReturnType<typeof watchlistMatches>;
  onRemove: () => void;
}) {
  const unmatched = watchlist.values.length - matches.length;

  return (
    <div className="rounded-xl border border-white/10 bg-card overflow-hidden">
      <div className="flex items-start justify-between gap-3 border-b border-white/10 px-4 py-3">
        <div className="min-w-0">
          <h3 className="text-[15px] font-medium text-[#D6D8D8]">{watchlist.name}</h3>
          {watchlist.description && (
            <p className="mt-0.5 text-[13px] text-[#D6D8D8]/70">{watchlist.description}</p>
          )}
          <p className="mt-1 text-[12px] text-[#D6D8D8]/55">
            {watchlist.values.length} values · {matches.length} in inventory
            {unmatched > 0 && ` · ${unmatched} not yet observed`}
            {" · "}
            {relativeTime(watchlist.createdAt)}
          </p>
        </div>
        <button
          onClick={onRemove}
          className="shrink-0 text-[#D6D8D8]/45 hover:text-red-300/80"
          title="Remove watchlist"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      {matches.length > 0 ? (
        <ul className="divide-y divide-white/[0.06]">
          {matches.map((ind) => (
            <li key={ind.id}>
              <EntityLink
                kind="indicator"
                id={ind.id}
                className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-white/[0.03]"
              >
                <span className="font-mono text-[14px] text-[#D6D8D8] break-all">{ind.value}</span>
                <span className="shrink-0 flex items-center gap-1 text-[12px] text-[#D6D8D8]/65">
                  <Eye className="h-3 w-3" />
                  {ind.internalObservation ? "internal" : "no internal hit"}
                </span>
              </EntityLink>
            </li>
          ))}
        </ul>
      ) : (
        <div className="px-4 py-6 text-center text-[13px] text-[#D6D8D8]/65">
          No inventory matches yet — values are tracked for when they land.
        </div>
      )}

      {unmatched > 0 && matches.length > 0 && (
        <div className="border-t border-white/10 px-4 py-2.5">
          <p className="text-[12px] text-[#D6D8D8]/55">
            Unmatched:{" "}
            {watchlist.values
              .filter(
                (v) =>
                  !matches.some(
                    (m) => normalizeWatchlistValue(m.value) === normalizeWatchlistValue(v)
                  )
              )
              .slice(0, 5)
              .map((v) => (
                <span key={v} className="font-mono text-[#D6D8D8]/70">
                  {v}{" "}
                </span>
              ))}
            {unmatched > 5 && `+${unmatched - 5} more`}
          </p>
        </div>
      )}
    </div>
  );
}
