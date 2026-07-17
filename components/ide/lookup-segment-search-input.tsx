"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
import { ideSuggestLookupAction } from "@/lib/ide/actions";
import {
  activeSuggestPrefix,
  applySuggestionToLookupInput,
  collectLookupSegments,
  lookupSegmentAlreadyPresent,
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
import { cn } from "@/lib/utils";

export function LookupSegmentSearchInput({
  value,
  onChange,
  onSubmit,
  excludeSegments = [],
  disabled = false,
  placeholder,
  ariaLabel,
  icon,
  inputClassName,
}: {
  value: string;
  onChange: (next: string) => void;
  onSubmit: (raw: string) => Promise<void> | void;
  excludeSegments?: string[];
  disabled?: boolean;
  placeholder: string;
  ariaLabel: string;
  icon: ReactNode;
  inputClassName?: string;
}) {
  const ctx = useIdeLookup();
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [suggestions, setSuggestions] = useState<LookupSuggestion[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const requestIdRef = useRef(0);
  const valueBeforeSuggestRef = useRef("");

  const suggestPrefix = useMemo(() => activeSuggestPrefix(value), [value]);
  const completedSegments = useMemo(
    () => splitLookupSearchInput(value).completedSegments,
    [value]
  );
  const blockedSegments = useMemo(
    () => [...excludeSegments, ...completedSegments],
    [excludeSegments, completedSegments]
  );

  const inputValue = useMemo(() => {
    if (previewIndex == null) return value;
    const suggestion = suggestions[previewIndex];
    if (!suggestion) return value;
    return applySuggestionToLookupInput(value, suggestion.value);
  }, [value, previewIndex, suggestions]);

  const localSuggestions = useMemo(() => {
    if (!ctx || !canSuggestLookupPrefix(value)) return [];
    return excludeSelectedLookupSuggestions(
      filterHistoryForSuggest(
        indicatorHistoryForSuggest(ctx.history),
        suggestPrefix,
        LOOKUP_SUGGEST_LIMIT
      ),
      blockedSegments
    );
  }, [ctx, value, suggestPrefix, blockedSegments]);

  useEffect(() => {
    if (!canSuggestLookupPrefix(value)) {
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
          const filteredRemote = excludeSelectedLookupSuggestions(remote, blockedSegments);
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
  }, [value, suggestPrefix, localSuggestions, blockedSegments]);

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

  const hasSuggestQuery = canSuggestLookupPrefix(value);
  const showSuggestions =
    suggestOpen && hasSuggestQuery && (suggestions.length > 0 || suggestLoading);
  const highlightIndex = previewIndex ?? -1;
  const showSpinner = (suggestLoading && !isSubmitting) || isSubmitting;

  function movePreview(nextIndex: number) {
    if (suggestions.length === 0) return;
    const clamped = Math.max(0, Math.min(nextIndex, suggestions.length - 1));
    setPreviewIndex(clamped);
    setSuggestOpen(true);
  }

  function resolveSubmitValue(): string {
    if (previewIndex != null && suggestions[previewIndex]) {
      return applySuggestionToLookupInput(value, suggestions[previewIndex].value);
    }
    return value;
  }

  function pickSuggestion(suggestion: LookupSuggestion) {
    const next = applySuggestionToLookupInput(value, suggestion.value);
    if (value.includes(",")) {
      if (lookupSegmentAlreadyPresent(suggestion.value, blockedSegments)) {
        return;
      }
      onChange(next);
      setPreviewIndex(null);
      setSuggestOpen(true);
      return;
    }
    void handleSubmit(next);
  }

  async function handleSubmit(rawValue: string) {
    const segments = collectLookupSegments(rawValue);
    if (segments.length === 0 || disabled || isSubmitting) return;

    setSuggestOpen(false);
    setPreviewIndex(null);
    setSuggestions([]);
    setIsSubmitting(true);
    try {
      await onSubmit(segments.join(", "));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleFormSubmit(event: FormEvent) {
    event.preventDefault();
    await handleSubmit(resolveSubmitValue());
  }

  return (
    <form onSubmit={handleFormSubmit} className="space-y-1.5">
      <div ref={rootRef} className="relative">
        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-foreground/45">
          {icon}
        </span>
        <input
          type="text"
          value={inputValue}
          onChange={(event) => {
            onChange(event.target.value);
            setPreviewIndex(null);
            setSuggestOpen(true);
          }}
          onFocus={() => {
            valueBeforeSuggestRef.current = value;
            setSuggestOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" && (showSuggestions || suggestions.length > 0)) {
              event.preventDefault();
              setSuggestOpen(true);
              movePreview(previewIndex == null ? 0 : previewIndex + 1);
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
            if (event.key === "Escape" && (showSuggestions || previewIndex != null)) {
              event.preventDefault();
              onChange(valueBeforeSuggestRef.current);
              setPreviewIndex(null);
              setSuggestOpen(false);
            }
          }}
          placeholder={placeholder}
          aria-label={ariaLabel}
          disabled={disabled || isSubmitting}
          role="combobox"
          aria-expanded={showSuggestions}
          aria-autocomplete="list"
          aria-activedescendant={
            highlightIndex >= 0 ? `bulk-add-suggest-${highlightIndex}` : undefined
          }
          className={cn(
            "w-full rounded-md border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 py-2 pl-8 pr-9 text-[13px] text-foreground outline-none transition-[border-color,background-color] duration-150 placeholder:text-foreground/45 focus:border-foreground/25 focus:bg-foreground/[0.05] dark:bg-black/30 disabled:cursor-not-allowed disabled:opacity-50",
            inputClassName
          )}
        />
        {showSpinner && (
          <div className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-foreground/50" />
          </div>
        )}
        {showSuggestions && (
          <ul
            role="listbox"
            className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 max-h-64 overflow-auto rounded-lg border border-foreground/10 bg-background py-1 shadow-xl"
          >
            {suggestLoading && suggestions.length === 0 && (
              <li className="px-3 py-2 text-[13px] text-foreground/65">Loading matches…</li>
            )}
            {suggestions.map((suggestion, index) => (
              <li
                key={`${suggestion.indicatorType}:${suggestion.value}`}
                id={`bulk-add-suggest-${index}`}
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
  );
}
