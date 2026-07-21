"use client";

import { Search } from "lucide-react";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
import { openLookupPalette } from "@/lib/ide/lookup-hotkeys";

/**
 * Lookup search trigger for the top nav. The field itself is read-only — it
 * exists to look like a search input, but clicking or focusing it always
 * pops the full lookup palette (commas-separated bulk entry, typeahead, and
 * CVE/malware routing all live there).
 */
export function IdeTopNavSearch() {
  const ctx = useIdeLookup();
  if (!ctx) return null;
  const { busy, bulkAllowed, usageExhausted } = ctx;

  return (
    <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
      <div className="relative w-full max-w-xl">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/45" />
        <input
          value=""
          readOnly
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
      </div>
    </div>
  );
}
