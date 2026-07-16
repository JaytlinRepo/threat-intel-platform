"use client";

import { useEffect, useState } from "react";
import { ExternalLink, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { explainTagAction } from "@/lib/tag-glossary/actions";
import {
  explainTag,
  hasTagExplanation,
  originLabel,
  type TagLibraryEntry,
} from "@/lib/tag-library";
import { cn } from "@/lib/utils";

const chipClassName =
  "inline-flex max-w-full items-center gap-1 rounded-full border border-foreground/15 bg-transparent px-2 py-0.5 text-[11px] uppercase tracking-widest text-foreground/85";

/** Tag chip — clickable glossary popover when an explanation exists; otherwise static. */
export function IndicatorTagChip({
  tag,
  onRemove,
  className,
}: {
  tag: string;
  onRemove?: () => void;
  className?: string;
}) {
  const canExplain = hasTagExplanation(tag);
  const [open, setOpen] = useState(false);
  const [entry, setEntry] = useState<TagLibraryEntry>(() => explainTag(tag));

  useEffect(() => {
    setEntry(explainTag(tag));
  }, [tag]);

  useEffect(() => {
    if (!canExplain || !open) return;
    let cancelled = false;
    void explainTagAction(tag)
      .then((fromDb) => {
        if (!cancelled) setEntry(fromDb);
      })
      .catch(() => {
        /* keep in-memory fallback */
      });
    return () => {
      cancelled = true;
    };
  }, [canExplain, open, tag]);

  const title = entry.label ?? entry.tag;
  const removeControl = onRemove ? (
    <span
      role="button"
      tabIndex={0}
      aria-label={`Remove tag ${tag}`}
      className="rounded-sm p-0.5 text-foreground/55 hover:bg-foreground/10 hover:text-foreground"
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onRemove();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          event.stopPropagation();
          onRemove();
        }
      }}
    >
      <X className="h-3 w-3" />
    </span>
  ) : null;

  if (!canExplain) {
    return (
      <span
        className={cn(chipClassName, "cursor-default text-foreground/70", className)}
        title="No glossary definition for this tag"
      >
        <span className="truncate">{tag}</span>
        {removeControl}
      </span>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            chipClassName,
            "transition-colors hover:border-foreground/30 hover:bg-foreground/[0.06] hover:text-foreground",
            className
          )}
          aria-label={`Explain tag ${title}`}
        >
          <span className="truncate">{tag}</span>
          {removeControl}
        </button>
      </PopoverTrigger>
      <PopoverContent side="bottom">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[15px] font-medium text-foreground">{title}</p>
            <Badge variant="outline" className="text-[10px] uppercase tracking-widest">
              {originLabel(entry.origin)}
            </Badge>
            {entry.category ? (
              <span className="text-[11px] uppercase tracking-widest text-foreground/65">
                {entry.category.replace(/-/g, " ")}
              </span>
            ) : null}
          </div>
          <p className="text-[13px] leading-relaxed text-foreground/75">{entry.description}</p>
          {entry.origin === "mitre" && entry.referenceUrl ? (
            <a
              href={entry.referenceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[13px] text-[hsl(var(--brand-cyan))] hover:underline"
            >
              {entry.referenceLabel ?? "MITRE ATT&CK"}
              <ExternalLink className="h-3 w-3" />
            </a>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
