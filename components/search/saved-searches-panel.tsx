"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import {
  cloneQuery,
  isQueryEmpty,
  savedSearchHref,
  visibleByScope,
} from "@/lib/saved-searches";
import type { SavedSearch, SearchScope } from "@/lib/types";
import type { StructuredQuery } from "@/lib/search-query";
import { Bell, Bookmark, Plus, Trash2 } from "lucide-react";

interface SavedSearchesPanelProps {
  query: StructuredQuery;
  naturalLanguage?: string;
  onLoad: (savedId: string) => void;
  onCreateWatchlist?: (saved: SavedSearch, matchThresholdScore: number) => void;
}

export function SavedSearchesPanel({
  query,
  naturalLanguage,
  onLoad,
  onCreateWatchlist,
}: SavedSearchesPanelProps) {
  const savedSearches = useStore((s) => s.savedSearches);
  const addSavedSearch = useStore((s) => s.addSavedSearch);
  const removeSavedSearch = useStore((s) => s.removeSavedSearch);
  const currentUserId = useStore((s) => s.currentUserId);

  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [scope, setScope] = useState<SearchScope>("personal");

  const visibleSearches = useMemo(
    () => visibleByScope(savedSearches, currentUserId),
    [savedSearches, currentUserId]
  );

  const canSave = !isQueryEmpty(cloneQuery(query));

  function handleSave() {
    const trimmed = name.trim();
    if (!trimmed) return;
    addSavedSearch({
      id: `ss_${Date.now()}`,
      name: trimmed,
      scope,
      createdBy: currentUserId,
      createdAt: new Date().toISOString(),
      naturalLanguage: naturalLanguage?.trim() || undefined,
      query: cloneQuery(query),
    });
    setName("");
    setScope("personal");
    setSaving(false);
  }

  return (
    <div className="rounded-md border border-foreground/10 bg-card">
      <div className="flex items-center justify-between border-b border-foreground/10 px-3 py-2">
        <div className="flex items-center gap-1.5 text-[13px] font-medium text-foreground/80">
          <Bookmark className="h-3.5 w-3.5" />
          Saved searches
        </div>
        {canSave && !saving && (
          <button
            onClick={() => setSaving(true)}
            className="inline-flex items-center gap-1 text-[12px] text-foreground/70 hover:text-foreground"
          >
            <Plus className="h-3 w-3" />
            Save
          </button>
        )}
      </div>

      {saving && (
        <div className="space-y-2 border-b border-foreground/10 px-3 py-2.5">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSave();
              if (e.key === "Escape") setSaving(false);
            }}
            placeholder="Name this search…"
            autoFocus
            className="w-full rounded-md border border-foreground/10 bg-foreground/[0.05] dark:bg-black/30 px-2.5 py-1.5 text-[13px] text-foreground focus:border-foreground/30 focus:outline-none"
          />
          <div className="flex items-center gap-2 text-[12px] text-foreground/70">
            <span>Scope</span>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as SearchScope)}
              className="rounded-md border border-foreground/10 bg-foreground/[0.05] dark:bg-black/30 px-2 py-1 text-[12px] text-foreground"
            >
              <option value="personal">Personal</option>
              <option value="team">Team</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setSaving(false)}
              className="text-[12px] text-foreground/70 hover:text-foreground"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={!name.trim()}
              className="rounded-full border border-foreground/30 px-2.5 py-0.5 text-[12px] text-foreground hover:border-foreground/60 disabled:opacity-40"
            >
              Save
            </button>
          </div>
        </div>
      )}

      <ul className="divide-y divide-foreground/[0.06]">
        {visibleSearches.length === 0 ? (
          <li className="px-3 py-3 text-[12px] text-foreground/65">
            Pin a query from the facets or search bar.
          </li>
        ) : (
          visibleSearches.map((saved) => (
            <li key={saved.id} className="group flex items-start gap-2 px-3 py-2.5">
              <button
                onClick={() => onLoad(saved.id)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="flex items-center gap-2">
                  <span className="text-[13px] text-foreground group-hover:underline">{saved.name}</span>
                  {(saved.scope ?? "personal") === "team" && (
                    <span className="rounded-full border border-foreground/15 px-1.5 py-0.5 text-[10px] uppercase tracking-widest text-foreground/60">
                      Team
                    </span>
                  )}
                </div>
                {saved.naturalLanguage && (
                  <div className="mt-0.5 truncate font-mono text-[11px] text-foreground/55">
                    {saved.naturalLanguage}
                  </div>
                )}
              </button>
              {onCreateWatchlist && (
                <button
                  onClick={() => onCreateWatchlist(saved, 500)}
                  className="shrink-0 text-foreground/65 hover:text-foreground/80"
                  title="Create watchlist alert"
                >
                  <Bell className="h-3.5 w-3.5" />
                </button>
              )}
              <Link
                href={savedSearchHref(saved)}
                className="shrink-0 text-foreground/65 hover:text-foreground/80"
                title="Open in new tab"
                onClick={(e) => e.stopPropagation()}
              >
                <span className="sr-only">Open</span>
                ↗
              </Link>
              {saved.createdBy === currentUserId && (
                <button
                  onClick={() => removeSavedSearch(saved.id)}
                  className="shrink-0 text-foreground/65 opacity-0 hover:text-red-700 dark:text-red-300/80 group-hover:opacity-100"
                  title="Remove"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
