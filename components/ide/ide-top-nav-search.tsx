"use client";

import { useState } from "react";
import { Loader2, Search } from "lucide-react";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";

/**
 * Lookup search for the top nav. Renders nothing outside the lookup workspace
 * (no context provider), so the account shell stays clean. A single input
 * drives single and comma-separated bulk lookups; pressing Enter runs them.
 */
export function IdeTopNavSearch() {
  const ctx = useIdeLookup();
  const [query, setQuery] = useState("");

  if (!ctx) return null;
  const { runLookup, busy, bulkAllowed } = ctx;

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
            className="w-full rounded-lg border border-white/10 bg-white/[0.04] py-2 pl-10 pr-9 text-[14px] outline-none focus:border-white/25"
          />
          {busy && (
            <Loader2 className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#D6D8D8]/60" />
          )}
        </div>
      </form>
    </div>
  );
}
