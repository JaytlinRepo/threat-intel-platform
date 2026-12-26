"use client";

import { Search } from "lucide-react";
import {
  SEARCH_FIELD_ICON_CLASS,
  SEARCH_FIELD_INPUT_CLASS,
  SEARCH_FIELD_KBD_CLASS,
  SEARCH_FIELD_SHELL_CLASS,
} from "@/components/design-system";
import { LookupBulkUploadButton } from "@/components/ide/lookup-bulk-upload-button";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
import { openLookupPalette } from "@/lib/ide/lookup-hotkeys";
import { cn } from "@/lib/utils";

/**
 * Lookup search trigger for the top nav. The field itself is read-only — it
 * exists to look like a search input, but clicking or focusing it always
 * pops the full lookup palette (commas-separated bulk entry, typeahead, and
 * CVE/malware routing all live there).
 */
export function IdeTopNavSearch() {
  const ctx = useIdeLookup();
  if (!ctx) return null;
  const { busy, bulkAllowed, usageExhausted, runBulkList, reportError } = ctx;

  return (
    <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
      <div
        className={cn(
          SEARCH_FIELD_SHELL_CLASS,
          "relative max-w-xl cursor-pointer",
          (busy || usageExhausted) && "opacity-60"
        )}
        onMouseDown={(event) => {
          event.preventDefault();
          if (!busy && !usageExhausted) openLookupPalette();
        }}
      >
        <Search className={SEARCH_FIELD_ICON_CLASS} aria-hidden />
        <input
          value=""
          readOnly
          tabIndex={0}
          onFocus={(event) => {
            if (busy || usageExhausted) return;
            openLookupPalette();
            event.currentTarget.blur();
          }}
          placeholder={
            usageExhausted
              ? "Daily Usage limit reached — resets tomorrow (UTC)"
              : bulkAllowed
                ? "IP, domain, URL, or hash — commas or upload a list (100)"
                : "IP, domain, URL, or hash"
          }
          className={cn(SEARCH_FIELD_INPUT_CLASS, "cursor-pointer")}
          disabled={busy || usageExhausted}
          aria-label="Open search"
          aria-keyshortcuts="/"
        />
        {!usageExhausted && (
          <kbd className={SEARCH_FIELD_KBD_CLASS} aria-hidden>
            /
          </kbd>
        )}
      </div>
      {bulkAllowed ? (
        <LookupBulkUploadButton
          disabled={busy || usageExhausted}
          label="Upload list"
          onValues={(values) => void runBulkList(values)}
          onError={reportError}
        />
      ) : null}
    </div>
  );
}
