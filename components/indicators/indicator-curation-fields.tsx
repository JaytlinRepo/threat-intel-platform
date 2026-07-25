"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { IndicatorTagChip } from "@/components/indicators/indicator-tag-chip";
import {
  normalizeIndicatorTag,
  parseIndicatorTagsInput,
} from "@/lib/indicator-curation";
import {
  buildTagLibrary,
  originLabel,
  predictTags,
  type TagLibraryEntry,
} from "@/lib/tag-library";
import { narrowIndicatorTags } from "@/lib/indicator-tag-display";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { Plus } from "lucide-react";

export function IndicatorTagsList({
  tags,
  emptyLabel = "No tags yet.",
  limit = 6,
}: {
  tags: string[];
  emptyLabel?: string;
  limit?: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const { visible, hidden } = useMemo(
    () => narrowIndicatorTags(tags, limit),
    [tags, limit]
  );

  if (visible.length === 0) {
    return <span className="text-[13px] text-foreground/65">{emptyLabel}</span>;
  }

  const shown = expanded ? [...visible, ...hidden] : visible;

  return (
    <div className="flex flex-wrap items-center gap-1.5 min-h-[28px]">
      {shown.map((tag) => (
        <IndicatorTagChip key={tag} tag={tag} />
      ))}
      {hidden.length > 0 && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center rounded-full border border-foreground/15 px-2 py-0.5 text-[11px] uppercase tracking-widest text-foreground/60 transition-colors hover:border-foreground/30 hover:text-foreground"
        >
          {expanded ? "Show less" : `+${hidden.length} more`}
        </button>
      )}
    </div>
  );
}

export function EditableIndicatorDescription({
  indicatorId,
  value,
  placeholder,
  readOnly,
  onSave,
}: {
  indicatorId: string;
  value: string;
  placeholder?: string;
  readOnly?: boolean;
  onSave: (description: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    setDraft(value);
    setDirty(false);
  }, [indicatorId, value]);

  function save() {
    const trimmed = draft.trim();
    onSave(trimmed);
    setDraft(trimmed);
    setDirty(false);
  }

  if (readOnly) {
    return (
      <p className="text-[15px] leading-relaxed text-foreground/85 whitespace-pre-wrap">
        {value || placeholder || "No description yet."}
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <Textarea
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          setDirty(e.target.value.trim() !== value);
        }}
        onBlur={() => {
          if (dirty) save();
        }}
        placeholder={placeholder ?? "Describe what this indicator is and why it matters…"}
        rows={4}
        className="min-h-[100px] resize-y border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 text-[15px] leading-relaxed text-foreground placeholder:text-foreground/65"
      />
      {dirty && (
        <div className="flex justify-end">
          <Button size="sm" variant="outline" onClick={save}>
            Save description
          </Button>
        </div>
      )}
    </div>
  );
}

function TagSuggestionList({
  suggestions,
  highlightIndex,
  onPick,
}: {
  suggestions: TagLibraryEntry[];
  highlightIndex: number;
  onPick: (entry: TagLibraryEntry) => void;
}) {
  if (suggestions.length === 0) return null;

  return (
    <ul
      role="listbox"
      className="absolute z-50 mt-1 max-h-48 w-full overflow-auto rounded-md border border-foreground/10 bg-background py-1 shadow-lg"
    >
      {suggestions.map((entry, idx) => (
        <li key={entry.tag} role="option" aria-selected={idx === highlightIndex}>
          <button
            type="button"
            className={cn(
              "flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-[13px] transition-colors",
              idx === highlightIndex
                ? "bg-foreground/10 text-foreground"
                : "text-foreground/85 hover:bg-foreground/[0.06]"
            )}
            onMouseDown={(e) => {
              e.preventDefault();
              onPick(entry);
            }}
          >
            <span className="font-mono uppercase tracking-wide">
              {entry.label ?? entry.tag}
            </span>
            <span className="shrink-0 text-[11px] text-foreground/65">
              {originLabel(entry.origin)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function EditableIndicatorTags({
  indicatorId,
  tags,
  readOnly,
  onSave,
}: {
  indicatorId: string;
  tags: string[];
  readOnly?: boolean;
  onSave: (tags: string[]) => void;
}) {
  const indicators = useStore((s) => s.indicators);
  const tagLibrary = useMemo(() => buildTagLibrary(indicators), [indicators]);

  const [draft, setDraft] = useState("");
  const [localTags, setLocalTags] = useState(tags);
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [listOpen, setListOpen] = useState(false);
  const [inputOpen, setInputOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLocalTags(tags);
    setDraft("");
    setListOpen(false);
    setHighlightIndex(0);
    setInputOpen(false);
  }, [indicatorId, tags]);

  const suggestions = useMemo(
    () =>
      predictTags(draft, {
        library: tagLibrary,
        exclude: localTags,
        limit: 8,
      }),
    [draft, tagLibrary, localTags]
  );

  useEffect(() => {
    setHighlightIndex(0);
  }, [draft, suggestions.length]);

  function commit(next: string[]) {
    const normalized = [...new Set(next.map(normalizeIndicatorTag).filter(Boolean))];
    setLocalTags(normalized);
    onSave(normalized);
  }

  function addTags(toAdd: string[]) {
    const normalized = toAdd.map(normalizeIndicatorTag).filter(Boolean);
    if (normalized.length === 0) return;
    commit([...localTags, ...normalized]);
    setDraft("");
    setListOpen(false);
    setHighlightIndex(0);
  }

  function addFromInput() {
    const next = parseIndicatorTagsInput(draft);
    if (next.length === 0) return;
    addTags(next);
  }

  function pickSuggestion(entry: TagLibraryEntry) {
    addTags([entry.tag]);
    inputRef.current?.focus();
  }

  function remove(tag: string) {
    commit(localTags.filter((t) => t !== tag));
  }

  function openInput() {
    setInputOpen(true);
    window.requestAnimationFrame(() => inputRef.current?.focus());
  }

  function closeInput() {
    setDraft("");
    setListOpen(false);
    setHighlightIndex(0);
    setInputOpen(false);
  }

  const showSuggestions = listOpen && suggestions.length > 0 && draft.trim().length > 0;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5 min-h-[28px]">
        {localTags.length === 0 && readOnly ? (
          <span className="text-[13px] text-foreground/65">No tags yet.</span>
        ) : (
          localTags.map((tag) => (
            <IndicatorTagChip
              key={tag}
              tag={tag}
              onRemove={readOnly ? undefined : () => remove(tag)}
            />
          ))
        )}
        {!readOnly && !inputOpen && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={openInput}
            className="h-7 px-2 text-[12px] text-foreground/70 hover:text-foreground"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </Button>
        )}
      </div>
      {!readOnly && inputOpen && (
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Input
              ref={inputRef}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setListOpen(true);
              }}
              onFocus={() => setListOpen(true)}
              onBlur={() => {
                window.setTimeout(() => setListOpen(false), 120);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown" && showSuggestions) {
                  e.preventDefault();
                  setHighlightIndex((i) => Math.min(i + 1, suggestions.length - 1));
                  return;
                }
                if (e.key === "ArrowUp" && showSuggestions) {
                  e.preventDefault();
                  setHighlightIndex((i) => Math.max(i - 1, 0));
                  return;
                }
                if (e.key === "Tab" && showSuggestions && suggestions[highlightIndex]) {
                  e.preventDefault();
                  pickSuggestion(suggestions[highlightIndex]);
                  return;
                }
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (showSuggestions && suggestions[highlightIndex]) {
                    pickSuggestion(suggestions[highlightIndex]);
                  } else {
                    addFromInput();
                  }
                }
                if (e.key === "Escape") {
                  closeInput();
                }
              }}
              placeholder="Add tags — type to see suggestions"
              className="h-9 border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 text-[14px] text-foreground placeholder:text-foreground/65"
              role="combobox"
              aria-expanded={showSuggestions}
              aria-autocomplete="list"
            />
            {showSuggestions && (
              <TagSuggestionList
                suggestions={suggestions}
                highlightIndex={highlightIndex}
                onPick={pickSuggestion}
              />
            )}
          </div>
          <Button type="button" size="sm" variant="outline" onClick={addFromInput}>
            Add
          </Button>
        </div>
      )}
    </div>
  );
}
