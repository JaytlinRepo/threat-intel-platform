"use client";

import { cn, relativeTime } from "@/lib/utils";
import { useEnterpriseLookup } from "@/components/research/enterprise-lookup-provider";
import { EnterpriseLookupDetail } from "@/components/research/enterprise-lookup-detail";

export function EnterpriseLookupWorkspace() {
  const { history, session, busy, error, openSession } = useEnterpriseLookup();

  return (
    <div className="grid min-h-[28rem] gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
        <div className="mb-2 text-[11px] uppercase tracking-widest text-[#D6D8D8]/50">
          Your research history
        </div>
        {history.length === 0 ? (
          <p className="text-[13px] text-[#D6D8D8]/55">
            Lookups you run stay here for you only — they are not added to tenant
            inventory.
          </p>
        ) : (
          <ul className="max-h-[36rem] space-y-1 overflow-y-auto">
            {history.map((row) => {
              const active = session?.id === row.id;
              return (
                <li key={row.id}>
                  <button
                    type="button"
                    onClick={() => void openSession(row.id)}
                    className={cn(
                      "w-full rounded-md px-2.5 py-2 text-left hover:bg-white/[0.04]",
                      active && "bg-white/[0.06]"
                    )}
                  >
                    <div className="truncate font-mono text-[12px] text-[#D6D8D8]">
                      {row.normalizedValue}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#D6D8D8]/50">
                      {row.indicatorType.replace(/_/g, " ")} ·{" "}
                      {relativeTime(row.lastViewedAt)}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </aside>

      <section className="min-w-0 rounded-lg border border-white/10 bg-white/[0.02] p-4 md:p-5">
        {error && (
          <p className="mb-4 rounded-md border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-[13px] text-amber-100/90">
            {error}
          </p>
        )}
        {busy && !session && (
          <p className="text-[14px] text-[#D6D8D8]/65">Looking up…</p>
        )}
        {!busy && !session && !error && (
          <div className="flex h-full min-h-[16rem] flex-col items-center justify-center px-4 text-center">
            <p className="text-[15px] text-[#D6D8D8]/80">Personal research lookup</p>
            <p className="mt-2 max-w-md text-[13px] text-[#D6D8D8]/60">
              Paste an IOC in the search bar above to enrich it with your tenant&apos;s
              configured vendors. Results stay in your research history and are never
              promoted to inventory from this tab.
            </p>
          </div>
        )}
        {session && <EnterpriseLookupDetail session={session} />}
      </section>
    </div>
  );
}
