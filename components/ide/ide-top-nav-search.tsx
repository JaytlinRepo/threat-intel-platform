"use client";

import { useEffect, useRef, useState } from "react";
import { Columns2, Loader2, Search } from "lucide-react";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
import { cn } from "@/lib/utils";

/**
 * Lookup search for the top nav. Renders nothing outside the lookup workspace
 * workspace (no context provider), so the account shell stays clean. A single
 * input drives single and comma-separated bulk lookups; Compare opens a small
 * popover with two fields.
 */
export function IdeTopNavSearch() {
  const ctx = useIdeLookup();
  const [query, setQuery] = useState("");
  const [compareOpen, setCompareOpen] = useState(false);
  const [left, setLeft] = useState("");
  const [right, setRight] = useState("");
  const compareRef = useRef<HTMLDivElement>(null);

  const initialCompareOpen = ctx?.initialCompareOpen ?? false;
  useEffect(() => {
    if (initialCompareOpen) setCompareOpen(true);
  }, [initialCompareOpen]);

  useEffect(() => {
    if (!compareOpen) return;
    function onPointerDown(event: MouseEvent) {
      if (compareRef.current && !compareRef.current.contains(event.target as Node)) {
        setCompareOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [compareOpen]);

  if (!ctx) return null;
  const { runLookup, runCompare, busy, bulkAllowed, compareAllowed } = ctx;

  return (
    <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
      <form
        className="flex w-full max-w-xl items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const value = query;
          setQuery("");
          void runLookup(value);
        }}
      >
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D6D8D8]/45" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={
              bulkAllowed
                ? "IP, domain, URL, hash, or email — separate with commas for bulk"
                : "IP, domain, URL, hash, or email"
            }
            className="w-full rounded-lg border border-white/10 bg-white/[0.04] py-2 pl-10 pr-3 text-[14px] outline-none focus:border-white/25"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="shrink-0 rounded-lg bg-[#D6D8D8] px-4 py-2 text-[13px] font-medium text-[#0F1523] disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Lookup"}
        </button>
      </form>

      {compareAllowed && (
        <div className="relative shrink-0" ref={compareRef}>
          <button
            type="button"
            onClick={() => setCompareOpen((open) => !open)}
            aria-label="Compare two indicators"
            title="Compare two indicators"
            className={cn(
              "rounded-lg border border-white/10 p-2 text-[#D6D8D8]/70 transition-colors hover:bg-white/[0.06] hover:text-[#D6D8D8]",
              compareOpen && "bg-white/[0.06] text-[#D6D8D8]"
            )}
          >
            <Columns2 className="h-4 w-4" />
          </button>

          {compareOpen && (
            <div className="absolute right-0 top-full z-50 mt-2 w-80 rounded-lg border border-white/10 bg-card p-3 shadow-xl">
              <p className="mb-2 text-[12px] text-[#D6D8D8]/60">
                Compare two indicators side by side. Counts as two lookups.
              </p>
              <form
                className="space-y-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void runCompare(left, right).then(() => {
                    setLeft("");
                    setRight("");
                    setCompareOpen(false);
                  });
                }}
              >
                <input
                  value={left}
                  onChange={(event) => setLeft(event.target.value)}
                  placeholder="First indicator"
                  className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-[14px] outline-none focus:border-white/25"
                  required
                />
                <input
                  value={right}
                  onChange={(event) => setRight(event.target.value)}
                  placeholder="Second indicator"
                  className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-[14px] outline-none focus:border-white/25"
                  required
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-[#D6D8D8] px-4 py-2 text-[13px] font-medium text-[#0F1523] disabled:opacity-60"
                >
                  {busy ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : "Compare"}
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
