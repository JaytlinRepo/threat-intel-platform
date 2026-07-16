"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  activityTagsForDraft,
  filterActivityTagSuggestions,
  normalizeActivityTag,
  type ActivityTagSuggestion,
} from "@/lib/submission/activity-tags";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";

export function ActivityTagInput({
  tags,
  onChange,
  label = "Suspected activity",
  className,
  invalid,
}: {
  tags: string[];
  onChange: (tags: string[]) => void;
  label?: string;
  className?: string;
  invalid?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);

  const suggestions = useMemo(
    () => filterActivityTagSuggestions(query, tags),
    [query, tags]
  );

  useEffect(() => {
    function onPointerDown(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  function addTag(raw: string) {
    const next = normalizeActivityTag(raw);
    if (!next) return;
    const exists = tags.some((t) => t.toLowerCase() === next.toLowerCase());
    if (exists) {
      setQuery("");
      return;
    }
    onChange(activityTagsForDraft([...tags, next]));
    setQuery("");
    setHighlight(0);
    setOpen(true);
  }

  function removeTag(tag: string) {
    onChange(tags.filter((t) => t !== tag));
  }

  function pickSuggestion(suggestion: ActivityTagSuggestion) {
    addTag(suggestion.label);
  }

  return (
    <div ref={rootRef} className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <Label
        className={cn(
          "min-h-10 text-[14px] font-medium leading-snug",
          invalid ? "text-red-700 dark:text-red-300/90" : "text-foreground/80"
        )}
      >
        {label}
        {invalid && <span className="ml-0.5 text-red-400">*</span>}
      </Label>

      <div
        className={cn(
          "min-h-11 rounded-md border bg-transparent px-2 py-1.5 shadow-sm",
          "focus-within:ring-1",
          invalid
            ? "border-red-400/50 ring-red-400/25 focus-within:ring-red-400/40"
            : "border-input focus-within:ring-ring"
        )}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {tags.map((tag) => (
            <span
              key={tag}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-foreground/10 bg-foreground/[0.06] dark:bg-black/40 px-2.5 py-0.5 text-[12.5px] text-foreground"
            >
              <span className="truncate">{tag}</span>
              <button
                type="button"
                onClick={() => removeTag(tag)}
                className="shrink-0 text-foreground/55 hover:text-foreground"
                aria-label={`Remove ${tag}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}

          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
              setHighlight(0);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setOpen(true);
                setHighlight((h) => Math.min(h + 1, Math.max(0, suggestions.length - 1)));
                return;
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setHighlight((h) => Math.max(h - 1, 0));
                return;
              }
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                if (open && suggestions[highlight]) {
                  pickSuggestion(suggestions[highlight]);
                  return;
                }
                addTag(query);
                return;
              }
              if (e.key === "Backspace" && !query && tags.length > 0) {
                removeTag(tags[tags.length - 1]!);
              }
              if (e.key === "Escape") {
                setOpen(false);
              }
            }}
            placeholder={tags.length === 0 ? "Type activity — e.g. C2, phishing, scanning" : "Add another"}
            className="h-7 min-w-[8rem] flex-1 border-0 bg-transparent px-1 text-[13px] shadow-none focus-visible:ring-0"
          />
        </div>
      </div>

      {open && suggestions.length > 0 && (
        <ul className="overflow-hidden rounded-md border border-foreground/10 bg-card shadow-md">
          {suggestions.map((suggestion, idx) => (
            <li key={suggestion.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pickSuggestion(suggestion)}
                className={cn(
                  "flex w-full items-center justify-between px-3 py-2 text-left text-[13px] transition-colors",
                  idx === highlight
                    ? "bg-foreground/[0.08] text-foreground"
                    : "text-foreground/85 hover:bg-foreground/[0.05]"
                )}
              >
                <span>{suggestion.label}</span>
                <span className="font-mono text-[11px] uppercase tracking-wider text-foreground/65">
                  {suggestion.id.replace(/_/g, " ")}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="text-[12px] text-foreground/55">
        Press Enter or comma to add. Suggestions match canonical activity classes.
      </p>
    </div>
  );
}
