"use client";

import { useState } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { cloneQuery, isQueryEmpty, savedSearchHref } from "@/lib/saved-searches";
import type { StructuredQuery } from "@/lib/search-query";
import { Bookmark, Plus, Trash2 } from "lucide-react";

interface SavedSearchesPanelProps {
  query: StructuredQuery;
  naturalLanguage?: string;
  onLoad: (savedId: string) => void;
}

export function SavedSearchesPanel({ query, naturalLanguage, onLoad }: SavedSearchesPanelProps) {
  const savedSearches = useStore((s) => s.savedSearches);
  const addSavedSearch = useStore((s) => s.addSavedSearch);
  const removeSavedSearch = useStore((s) => s.removeSavedSearch);
  const currentUserId = useStore((s) => s.currentUserId);

  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");

  const canSave = !isQueryEmpty(cloneQuery(query));

  function handleSave() {
    const trimmed = name.trim();
    if (!trimmed) return;
    addSavedSearch({
      id: `ss_${Date.now()}`,
      name: trimmed,
      createdBy: currentUserId,
      createdAt: new Date().toISOString(),
      naturalLanguage: naturalLanguage?.trim() || undefined,
      query: cloneQuery(query),
    });
    setName("");
    setSaving(false);
  }

  return (
    <div className="rounded-md border border-white/10 bg-card">
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
        <div className="flex items-center gap-1.5 text-[13px] font-medium text-[#D6D8D8]/80">
          <Bookmark className="h-3.5 w-3.5" />
          Saved searches
        </div>
        {canSave && !saving && (
          <button
            onClick={() => setSaving(true)}
            className="inline-flex items-center gap-1 text-[12px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
          >
            <Plus className="h-3 w-3" />
            Save
          </button>
        )}
      </div>

      {saving && (
        <div className="space-y-2 border-b border-white/10 px-3 py-2.5">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSave();
              if (e.key === "Escape") setSaving(false);
            }}
            placeholder="Name this search…"
            autoFocus
            className="w-full rounded-md border border-white/10 bg-black/30 px-2.5 py-1.5 text-[13px] text-[#D6D8D8] focus:border-white/30 focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setSaving(false)}
              className="text-[12px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={!name.trim()}
              className="rounded-full border border-[#D6D8D8]/30 px-2.5 py-0.5 text-[12px] text-[#D6D8D8] hover:border-[#D6D8D8]/60 disabled:opacity-40"
            >
              Save
            </button>
          </div>
        </div>
      )}

      <ul className="divide-y divide-white/[0.06]">
        {savedSearches.length === 0 ? (
          <li className="px-3 py-3 text-[12px] text-[#D6D8D8]/65">
            Pin a query from the facets or search bar.
          </li>
        ) : (
          savedSearches.map((s) => (
            <li key={s.id} className="group flex items-start gap-2 px-3 py-2.5">
              <button
                onClick={() => onLoad(s.id)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="text-[13px] text-[#D6D8D8] group-hover:underline">{s.name}</div>
                {s.naturalLanguage && (
                  <div className="mt-0.5 truncate font-mono text-[11px] text-[#D6D8D8]/55">
                    {s.naturalLanguage}
                  </div>
                )}
              </button>
              <Link
                href={savedSearchHref(s)}
                className="shrink-0 text-[#D6D8D8]/45 hover:text-[#D6D8D8]/80"
                title="Open in new tab"
                onClick={(e) => e.stopPropagation()}
              >
                <span className="sr-only">Open</span>
                ↗
              </Link>
              <button
                onClick={() => removeSavedSearch(s.id)}
                className="shrink-0 text-[#D6D8D8]/45 opacity-0 hover:text-red-300/80 group-hover:opacity-100"
                title="Remove"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}

/** Inline chips for empty-search state — quick entry points. */
export function SavedSearchChips() {
  const savedSearches = useStore((s) => s.savedSearches);
  if (savedSearches.length === 0) return null;

  return (
    <div className="mt-4 flex flex-wrap justify-center gap-2">
      {savedSearches.slice(0, 4).map((s) => (
        <Link
          key={s.id}
          href={savedSearchHref(s)}
          className="rounded-full border border-white/10 px-3 py-1 text-[12px] text-[#D6D8D8]/75 hover:border-white/25 hover:text-[#D6D8D8]"
        >
          {s.name}
        </Link>
      ))}
    </div>
  );
}
