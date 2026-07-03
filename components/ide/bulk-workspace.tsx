"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { ideBulkLookupAction } from "@/lib/ide/actions";

export function BulkWorkspace() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<
    Awaited<ReturnType<typeof ideBulkLookupAction>>["results"] | null
  >(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const lines = text.split(/\r?\n/);
      const { results: rows } = await ideBulkLookupAction(lines);
      setResults(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="h-full overflow-y-auto p-4 md:p-6">
      <h1 className="text-[22px] font-medium">Bulk lookup</h1>
      <p className="mt-1 text-[14px] text-[#D6D8D8]/65">
        Paste one indicator per line (Pro and Max). Each line counts against your monthly lookup quota.
      </p>
      <form className="mt-6 space-y-3" onSubmit={onSubmit}>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={12}
          placeholder="203.0.113.50&#10;evil.example.com&#10;abc123…"
          className="w-full rounded-lg border border-white/10 bg-card px-3 py-2.5 font-mono text-[13px]"
        />
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-[#D6D8D8] px-4 py-2.5 text-[14px] font-medium text-[#0F1523] disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Run bulk lookup"}
        </button>
      </form>
      {error && <p className="mt-4 text-[13px] text-red-100/90">{error}</p>}
      {results && (
        <ul className="mt-6 space-y-2">
          {results.map((row) => (
            <li
              key={`${row.line}-${row.value}`}
              className="flex flex-wrap items-center gap-2 rounded-md border border-white/10 px-3 py-2 text-[13px]"
            >
              <span className="text-[#D6D8D8]/50">#{row.line}</span>
              <span className="font-mono">{row.value}</span>
              {row.sessionId ? (
                <Link href={`/ide?session=${row.sessionId}`} className="underline text-[#D6D8D8]/80">
                  Open
                </Link>
              ) : (
                <span className="text-red-200/80">{row.error}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
