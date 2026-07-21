"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { DEVELOPER_API_ENDPOINTS } from "@/lib/api/developer-catalog";
import {
  buildDocsSearchIndex,
  guideLabel,
  searchDocs,
  type DocsSearchEntry,
} from "@/lib/docs/search-index";
import { cn } from "@/lib/utils";

const DOCS_INDEX = buildDocsSearchIndex({ endpoints: DEVELOPER_API_ENDPOINTS });

export function DocsSearchBar({ className }: { className?: string }) {
  const router = useRouter();
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const results = useMemo(() => searchDocs(DOCS_INDEX, query), [query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        const target = event.target as HTMLElement | null;
        if (target?.closest("input, textarea, [contenteditable=true]")) return;
        event.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  function goTo(entry: DocsSearchEntry) {
    setQuery("");
    setOpen(false);
    const [pathname, hash] = entry.href.split("#");
    const onSamePage =
      typeof window !== "undefined" && window.location.pathname === pathname;
    router.push(entry.href);
    if (onSamePage && hash) {
      requestAnimationFrame(() => {
        document.getElementById(hash)?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      setOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (!open || results.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((i) => (i + 1) % results.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((i) => (i - 1 + results.length) % results.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const entry = results[activeIndex];
      if (entry) goTo(entry);
    }
  }

  const showPanel = open && query.trim().length > 0;

  return (
    <div ref={rootRef} className={cn("relative w-full max-w-sm", className)}>
      <label className="sr-only" htmlFor="docs-search">
        Search documentation
      </label>
      <div className="flex items-center gap-2 rounded-full border border-foreground/15 bg-foreground/[0.03] px-4 py-2 focus-within:border-foreground/35">
        <Search className="h-3.5 w-3.5 shrink-0 text-foreground/55" aria-hidden />
        <input
          ref={inputRef}
          id="docs-search"
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Search docs…"
          autoComplete="off"
          role="combobox"
          aria-expanded={showPanel}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            showPanel && results[activeIndex]
              ? `${listId}-option-${activeIndex}`
              : undefined
          }
          className="min-w-0 flex-1 bg-transparent text-[14px] text-foreground outline-none placeholder:text-foreground/45"
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            className="rounded-full p-0.5 text-foreground/55 hover:text-foreground"
            aria-label="Clear search"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <kbd className="hidden rounded-full border border-foreground/10 px-1.5 py-0.5 font-mono text-[10px] text-foreground/45 sm:inline">
            ⌘K
          </kbd>
        )}
      </div>

      {showPanel ? (
        <div
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-2xl border border-foreground/[0.08] bg-background shadow-[0_14px_40px_-24px_hsl(var(--brand-magenta)/0.45)]"
        >
          {results.length === 0 ? (
            <p className="px-3 py-3 text-[13px] text-foreground/65">No matching topics.</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto py-1">
              {results.map((entry, index) => {
                const active = index === activeIndex;
                return (
                  <li key={entry.id} role="option" aria-selected={active} id={`${listId}-option-${index}`}>
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => goTo(entry)}
                      className={cn(
                        "flex w-full flex-col gap-0.5 px-3 py-2.5 text-left transition-colors",
                        active ? "bg-foreground/[0.06] dark:bg-black/40" : "hover:bg-foreground/[0.04]"
                      )}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="truncate text-[14px] text-foreground">{entry.title}</span>
                        <span className="shrink-0 text-[11px] uppercase tracking-[0.12em] text-foreground/50">
                          {guideLabel(entry.guide)}
                        </span>
                      </div>
                      <span className="line-clamp-1 text-[12px] text-foreground/60">{entry.blurb}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
