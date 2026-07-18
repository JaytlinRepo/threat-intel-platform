"use client";

import { type ClipboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
import { ideSuggestLookupAction } from "@/lib/ide/actions";
import { isValidCveId } from "@/lib/platform-feeds/cve-id";
import {
  activeSuggestPrefix,
  applySuggestionToLookupInput,
  collectLookupSegments,
  hasDuplicateLookupSegments,
  lookupSegmentAlreadyPresent,
  pastedLookupValue,
  splitLookupSearchInput,
} from "@/lib/ide/lookup-search-input";
import {
  canSuggestLookupPrefix,
  excludeSelectedLookupSuggestions,
  filterHistoryForSuggest,
  LOOKUP_SUGGEST_DEBOUNCE_MS,
  LOOKUP_SUGGEST_LIMIT,
  type LookupSuggestion,
} from "@/lib/ide/lookup-suggest";
import { indicatorHistoryForSuggest } from "@/lib/ide/history-entry";
import { openLookupPalette } from "@/lib/ide/lookup-hotkeys";
import { cn } from "@/lib/utils";

/**
 * Lookup search for the top nav. Commas separate bulk indicators; typeahead uses
 * the active segment after the last comma. Enter runs single or bulk lookup.
 */
export function IdeTopNavSearch() {
  const ctx = useIdeLookup();
  const [typedQuery, setTypedQuery] = useState("");
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [suggestions, setSuggestions] = useState<LookupSuggestion[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const requestIdRef = useRef(0);
  const typedQueryBeforeSuggestRef = useRef("");

  const suggestPrefix = useMemo(() => activeSuggestPrefix(typedQuery), [typedQuery]);
  const completedSegments = useMemo(
    () => splitLookupSearchInput(typedQuery).completedSegments,
    [typedQuery]
  );

  const inputValue = useMemo(() => {
    if (previewIndex == null) return typedQuery;
    const suggestion = suggestions[previewIndex];
    if (!suggestion) return typedQuery;
    return applySuggestionToLookupInput(typedQuery, suggestion.value);
  }, [typedQuery, previewIndex, suggestions]);

  const localSuggestions = useMemo(() => {
    if (!ctx || !canSuggestLookupPrefix(typedQuery)) return [];
    return excludeSelectedLookupSuggestions(
      filterHistoryForSuggest(
        indicatorHistoryForSuggest(ctx.history),
        suggestPrefix,
        LOOKUP_SUGGEST_LIMIT
      ),
      completedSegments
    );
  }, [ctx, typedQuery, suggestPrefix, completedSegments]);

  useEffect(() => {
    if (!canSuggestLookupPrefix(typedQuery)) {
      setSuggestions([]);
      setSuggestLoading(false);
      return;
    }

    setSuggestions(localSuggestions);
    const requestId = (requestIdRef.current += 1);
    const timer = window.setTimeout(() => {
      setSuggestLoading(true);
      void ideSuggestLookupAction({ prefix: suggestPrefix })
        .then((remote) => {
          if (requestId !== requestIdRef.current) return;
          const filteredRemote = excludeSelectedLookupSuggestions(remote, completedSegments);
          if (filteredRemote.length > 0) {
            setSuggestions(filteredRemote);
          }
        })
        .catch(() => {
          if (requestId !== requestIdRef.current) return;
        })
        .finally(() => {
          if (requestId === requestIdRef.current) setSuggestLoading(false);
        });
    }, LOOKUP_SUGGEST_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [typedQuery, suggestPrefix, localSuggestions, completedSegments]);

  useEffect(() => {
    setPreviewIndex(null);
  }, [suggestPrefix, suggestions.length]);

  useEffect(() => {
    if (previewIndex != null && previewIndex >= suggestions.length) {
      setPreviewIndex(suggestions.length > 0 ? suggestions.length - 1 : null);
    }
  }, [previewIndex, suggestions.length]);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setSuggestOpen(false);
        setPreviewIndex(null);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  if (!ctx) return null;
  const { runLookup, busy, bulkAllowed, clearError, usageExhausted } = ctx;

  const hasSuggestQuery = canSuggestLookupPrefix(typedQuery);
  const showSuggestions =
    suggestOpen && hasSuggestQuery && (suggestions.length > 0 || suggestLoading);
  const highlightIndex = previewIndex ?? -1;

  function clearSuggestUi() {
    setSuggestOpen(false);
    setPreviewIndex(null);
    setSuggestions([]);
  }

  function submitLookup(value: string) {
    // A CVE id is a reference search, not an IOC — route it straight through
    // (collectLookupSegments would otherwise drop it as an invalid indicator).
    const trimmed = value.trim();
    if (isValidCveId(trimmed)) {
      clearSuggestUi();
      setTypedQuery("");
      clearError();
      void runLookup(trimmed);
      return;
    }

    const segments = collectLookupSegments(value);
    if (segments.length === 0) return;

    clearSuggestUi();
    if (hasDuplicateLookupSegments(segments)) {
      void runLookup(segments.join(", "));
      return;
    }

    setTypedQuery("");
    clearError();
    void runLookup(segments.join(", "));
  }

  function pickSuggestion(suggestion: LookupSuggestion) {
    const next = applySuggestionToLookupInput(typedQuery, suggestion.value);
    if (typedQuery.includes(",")) {
      const { completedSegments } = splitLookupSearchInput(typedQuery);
      if (lookupSegmentAlreadyPresent(suggestion.value, completedSegments)) {
        return;
      }
      setTypedQuery(next);
      setPreviewIndex(null);
      setSuggestOpen(true);
      return;
    }
    submitLookup(next);
  }

  function movePreview(nextIndex: number) {
    if (suggestions.length === 0) return;
    const clamped = Math.max(0, Math.min(nextIndex, suggestions.length - 1));
    setPreviewIndex(clamped);
    setSuggestOpen(true);
  }

  function handleQueryChange(next: string) {
    const { completedSegments: nextCompleted } = splitLookupSearchInput(next);
    const { completedSegments: prevCompleted } = splitLookupSearchInput(typedQuery);
    if (nextCompleted.length > prevCompleted.length) {
      const added = nextCompleted.slice(prevCompleted.length);
      for (const segment of added) {
        if (lookupSegmentAlreadyPresent(segment, prevCompleted)) {
          return;
        }
      }
    }
    setTypedQuery(next);
    setPreviewIndex(null);
    setSuggestOpen(true);
    clearError();
  }

  // Paste a defanged indicator (hxxp://, 1[.]2[.]3[.]4) or a whole report
  // paragraph and get clean, ready-to-look-up values — see pastedLookupValue.
  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const next = pastedLookupValue(event.clipboardData.getData("text"));
    if (next == null) return; // clean single token — let the browser paste it
    event.preventDefault();
    handleQueryChange(next);
  }

  function resolveSubmitValue(): string {
    if (previewIndex != null && suggestions[previewIndex]) {
      return applySuggestionToLookupInput(typedQuery, suggestions[previewIndex].value);
    }
    return typedQuery;
  }

  return (
    <div ref={rootRef} className="flex min-w-0 flex-1 items-center justify-center gap-2">
      <form
        className="flex w-full max-w-xl items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          submitLookup(resolveSubmitValue());
        }}
      >
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/45" />
          <input
            value={inputValue}
            readOnly
            onChange={(event) => handleQueryChange(event.target.value)}
            onPaste={handlePaste}
            onMouseDown={(event) => {
              // The top-nav field is a trigger: clicking pops out the search palette.
              event.preventDefault();
              if (!busy && !usageExhausted) openLookupPalette();
            }}
            onFocus={(event) => {
              if (busy || usageExhausted) return;
              openLookupPalette();
              event.currentTarget.blur();
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" && (showSuggestions || suggestions.length > 0)) {
                event.preventDefault();
                setSuggestOpen(true);
                if (previewIndex == null) {
                  movePreview(0);
                } else {
                  movePreview(previewIndex + 1);
                }
                return;
              }
              if (event.key === "ArrowUp" && showSuggestions) {
                event.preventDefault();
                if (previewIndex == null || previewIndex <= 0) {
                  setPreviewIndex(null);
                } else {
                  movePreview(previewIndex - 1);
                }
                return;
              }
              if (event.key === "Home" && showSuggestions && suggestions.length > 0) {
                event.preventDefault();
                movePreview(0);
                return;
              }
              if (event.key === "End" && showSuggestions && suggestions.length > 0) {
                event.preventDefault();
                movePreview(suggestions.length - 1);
                return;
              }
              if (event.key === "Escape") {
                if (showSuggestions || previewIndex != null) {
                  event.preventDefault();
                  setTypedQuery(typedQueryBeforeSuggestRef.current);
                  setPreviewIndex(null);
                  setSuggestOpen(false);
                }
              }
            }}
            placeholder={
              usageExhausted
                ? "Daily Usage limit reached — resets tomorrow (UTC)"
                : bulkAllowed
                  ? "IP, domain, URL, or hash — separate with commas for bulk"
                  : "IP, domain, URL, or hash"
            }
            className="w-full cursor-pointer rounded-lg border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 py-2 pl-10 pr-9 text-[14px] outline-none transition-[border-color,background-color] duration-150 hover:border-foreground/20 hover:bg-foreground/[0.06] focus:border-foreground/25 focus:bg-foreground/[0.05] dark:bg-black/30 disabled:opacity-60"
            disabled={busy || usageExhausted}
            aria-label="Open search"
            aria-keyshortcuts="/"
          />
          {suggestLoading && !busy && (
            <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center">
              <Loader2 className="h-4 w-4 animate-spin text-foreground/50" />
            </div>
          )}
          {showSuggestions && (
            <ul
              role="listbox"
              className="absolute left-0 right-0 top-[calc(100%+6px)] z-[90] max-h-64 overflow-auto rounded-lg border border-foreground/10 bg-background py-1 shadow-xl"
            >
              {suggestLoading && suggestions.length === 0 && (
                <li className="px-3 py-2 text-[13px] text-foreground/65">Loading matches…</li>
              )}
              {suggestions.map((suggestion, index) => (
                <li
                  key={`${suggestion.indicatorType}:${suggestion.value}`}
                  id={`lookup-suggest-${index}`}
                  role="option"
                  aria-selected={index === highlightIndex}
                >
                  <button
                    type="button"
                    className={cn(
                      "flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors",
                      index === highlightIndex
                        ? "bg-foreground/10 text-foreground"
                        : "text-foreground/85 hover:bg-foreground/[0.06]"
                    )}
                    onMouseEnter={() => movePreview(index)}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      pickSuggestion(suggestion);
                    }}
                  >
                    <span className="min-w-0 truncate font-mono text-[13px]">{suggestion.value}</span>
                    <span className="shrink-0 text-[11px] uppercase tracking-widest text-foreground/50">
                      {suggestion.indicatorType.replace(/_/g, " ")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </form>
    </div>
  );
}
