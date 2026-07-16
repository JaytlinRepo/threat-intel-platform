"use client";

import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { lookupTechnique, mitreUrl } from "@/lib/mitre";
import { explainTagAction } from "@/lib/tag-glossary/actions";
import { originLabel, type TagLibraryEntry } from "@/lib/tag-library";
import { cn } from "@/lib/utils";

type MitreTechniqueExplainVariant = "link" | "chip" | "compact";

/**
 * Click-to-explain ATT&CK technique — same glossary popover pattern as tags.
 * Loads official ATT&CK copy on open; MITRE URL is offered at the bottom of the card.
 */
export function MitreTechniqueExplain({
  techniqueId,
  name: nameProp,
  variant = "link",
  className,
}: {
  techniqueId: string;
  name?: string;
  variant?: MitreTechniqueExplainVariant;
  className?: string;
}) {
  const catalog = lookupTechnique(techniqueId);
  const displayName = nameProp ?? catalog.name;
  const [open, setOpen] = useState(false);
  const [entry, setEntry] = useState<TagLibraryEntry | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setIsLoading(true);
    void explainTagAction(techniqueId)
      .then((fromStore) => {
        if (!cancelled) setEntry(fromStore);
      })
      .catch(() => {
        if (!cancelled) setEntry(null);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, techniqueId]);

  const title = entry?.label ?? `${techniqueId} ${displayName}`;
  const hasOfficial =
    entry?.origin === "mitre" && Boolean(entry.description?.trim());
  const description = hasOfficial
    ? entry!.description!
    : isLoading || (open && !entry)
      ? "Loading ATT&CK description…"
      : `${displayName}. Official ATT&CK description could not be loaded for ${techniqueId}.`;
  const referenceUrl = entry?.referenceUrl ?? mitreUrl(techniqueId);
  const referenceLabel = entry?.referenceLabel ?? `MITRE ATT&CK ${techniqueId}`;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Explain ATT&CK technique ${techniqueId}`}
          title={`${techniqueId} · ${displayName}`}
          className={cn(triggerClass(variant), className)}
        >
          {variant === "link" ? (
            <span className="underline decoration-white/20 group-hover:decoration-white/50">
              {techniqueId}
            </span>
          ) : (
            <>
              <span className="font-mono text-foreground/65">{techniqueId}</span>
              <span className="max-w-[14rem] truncate text-foreground/90">{displayName}</span>
            </>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent side="bottom" className="w-80">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[15px] font-medium text-foreground">{title}</p>
            <Badge variant="outline" className="text-[10px] uppercase tracking-widest">
              {originLabel(hasOfficial ? "mitre" : entry?.origin ?? "mitre")}
            </Badge>
            <span className="text-[11px] uppercase tracking-widest text-foreground/50">
              {(entry?.category ?? "technique").replace(/-/g, " ")}
            </span>
          </div>
          <p className="text-[13px] leading-relaxed text-foreground/75">{description}</p>
          <a
            href={referenceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-[13px] text-[hsl(var(--brand-cyan))] hover:underline"
          >
            {referenceLabel}
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function triggerClass(variant: MitreTechniqueExplainVariant): string {
  switch (variant) {
    case "chip":
      return "inline-flex items-center gap-1.5 rounded-md border border-foreground/10 bg-card px-2 py-1 text-left text-[12px] text-foreground/90 transition-colors hover:border-foreground/25 hover:text-foreground";
    case "compact":
      return "inline-flex items-center gap-1 rounded border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-1.5 py-0.5 text-left text-[11px] text-foreground/85 transition-colors hover:border-foreground/25 hover:bg-foreground/[0.06]";
    default:
      return "group inline text-left text-[13px] text-foreground/85 hover:text-foreground";
  }
}
