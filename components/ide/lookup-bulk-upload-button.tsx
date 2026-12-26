"use client";

import { useRef, useState } from "react";
import { Loader2, Upload } from "lucide-react";
import {
  assertBulkLookupUploadFile,
  BULK_LOOKUP_UPLOAD_ACCEPT,
  parseBulkLookupUploadText,
} from "@/lib/ide/bulk-lookup-upload";
import { BULK_LOOKUP_MAX_SIZE } from "@/lib/ide/bulk-lookup";
import { cn } from "@/lib/utils";

export function LookupBulkUploadButton({
  disabled = false,
  compact = false,
  label,
  onValues,
  onError,
}: {
  disabled?: boolean;
  compact?: boolean;
  /** Visible label — omit for an icon-only control. */
  label?: string;
  onValues: (values: string[]) => void | Promise<void>;
  onError: (message: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);

  async function handleFile(file: File) {
    const sizeError = assertBulkLookupUploadFile(file);
    if (sizeError) {
      onError(sizeError);
      return;
    }
    setReading(true);
    try {
      const text = await file.text();
      const parsed = parseBulkLookupUploadText(text);
      if (!parsed.ok) {
        onError(parsed.message);
        return;
      }
      await onValues(parsed.values);
    } catch {
      onError("Couldn't read that file. Use a .txt or .csv list of indicators.");
    } finally {
      setReading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={BULK_LOOKUP_UPLOAD_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        disabled={disabled || reading}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void handleFile(file);
        }}
      />
      <button
        type="button"
        disabled={disabled || reading}
        onMouseDown={(event) => event.stopPropagation()}
        onClick={() => inputRef.current?.click()}
        aria-label={label ?? `Upload indicator list (up to ${BULK_LOOKUP_MAX_SIZE})`}
        title={`Upload a .txt or .csv list (up to ${BULK_LOOKUP_MAX_SIZE})`}
        className={cn(
          "inline-flex shrink-0 items-center justify-center border border-foreground/12 text-foreground/70 transition-colors",
          "hover:border-foreground/20 hover:bg-foreground/[0.04] hover:text-foreground",
          "disabled:cursor-not-allowed disabled:opacity-50",
          label
            ? "gap-1.5 rounded-xl px-3 py-2 text-[13px]"
            : compact
              ? "h-8 w-8 rounded-xl"
              : "h-10 w-10 rounded-xl"
        )}
      >
        {reading ? (
          <Loader2 className={cn("animate-spin", compact ? "h-3.5 w-3.5" : "h-4 w-4")} />
        ) : (
          <Upload className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} aria-hidden />
        )}
        {label ? <span>{label}</span> : null}
      </button>
    </>
  );
}
