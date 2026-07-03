"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { SourceResourcesView } from "@/components/enrichment/source-resources-view";
import { MitrePanel } from "@/components/ide/mitre-panel";
import { ideCompareAction } from "@/lib/ide/actions";

export function CompareWorkspace() {
  const [left, setLeft] = useState("");
  const [right, setRight] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Awaited<ReturnType<typeof ideCompareAction>> | null>(null);

  async function onCompare(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setResult(await ideCompareAction({ left, right }));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="h-full overflow-y-auto p-4 md:p-6">
      <h1 className="text-[22px] font-medium">Compare indicators</h1>
      <p className="mt-1 text-[14px] text-[#D6D8D8]/65">
        Side-by-side vendor enrichment. Counts as two lookups against your monthly quota.
      </p>
      <form className="mt-6 grid gap-3 md:grid-cols-2" onSubmit={onCompare}>
        <input
          value={left}
          onChange={(e) => setLeft(e.target.value)}
          placeholder="First indicator"
          className="rounded-lg border border-white/10 bg-card px-3 py-2.5 text-[14px]"
          required
        />
        <input
          value={right}
          onChange={(e) => setRight(e.target.value)}
          placeholder="Second indicator"
          className="rounded-lg border border-white/10 bg-card px-3 py-2.5 text-[14px]"
          required
        />
        <button
          type="submit"
          disabled={busy}
          className="md:col-span-2 rounded-lg bg-[#D6D8D8] py-2.5 text-[14px] font-medium text-[#0F1523] disabled:opacity-60"
        >
          {busy ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : "Compare"}
        </button>
      </form>
      {error && <p className="mt-4 text-[13px] text-red-100/90">{error}</p>}
      {result && (
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          {(["left", "right"] as const).map((side) => {
            const pane = result[side];
            return (
              <section key={side} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <h2 className="font-mono text-[15px]">{pane.value}</h2>
                <p className="mt-2 text-[13px] text-[#D6D8D8]/70">{pane.openContext.summary}</p>
                <div className="mt-4">
                  <SourceResourcesView enrichment={pane.enrichment} />
                </div>
                <div className="mt-4">
                  <MitrePanel techniqueIds={pane.mitreTechniqueIds} />
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
