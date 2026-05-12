"use client";
import { useStore } from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";

export default function ThreatGroupsPage() {
  const groups = useStore((s) => s.threatGroups);
  const campaigns = useStore((s) => s.campaigns);
  const indicators = useStore((s) => s.indicators);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <section>
        <div className="text-[11px] uppercase tracking-[0.18em] text-neutral-500">
          Threat groups · {groups.length}
        </div>
      </section>

      <section className="space-y-4">
        {groups.map((g) => {
          const groupCampaigns = campaigns.filter((c) => c.threatGroupId === g.id);
          const groupIndicators = indicators.filter((i) => i.threatGroupIds.includes(g.id));
          return (
            <article
              key={g.id}
              className="rounded-xl border border-neutral-200 bg-white p-6 md:p-8"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-[22px] font-medium tracking-tight text-neutral-900">
                    {g.canonicalName}
                  </h2>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] uppercase tracking-[0.18em] text-neutral-500">Aliases</span>
                    {g.aliases.map((a) => (
                      <Badge key={a} variant="outline" className="text-[10px]">
                        {a}
                      </Badge>
                    ))}
                  </div>
                </div>
                <Badge
                  variant={g.active ? "default" : "outline"}
                  className="text-[10px] uppercase tracking-widest"
                >
                  {g.active ? "Active" : "Dormant"}
                </Badge>
              </div>

              <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-[13px]">
                <DetailRow label="Motivation" value={g.motivation} />
                <DetailRow label="Origin" value={g.origin} />
              </div>

              {groupCampaigns.length > 0 && (
                <div className="mt-6">
                  <div className="text-[10px] uppercase tracking-[0.18em] text-neutral-500">
                    Campaigns · {groupCampaigns.length}
                  </div>
                  <ul className="mt-2 space-y-2">
                    {groupCampaigns.map((c) => (
                      <li
                        key={c.id}
                        className="rounded-md border border-neutral-200 bg-neutral-50/60 p-3"
                      >
                        <div className="text-[13px] font-medium text-neutral-900">{c.name}</div>
                        <div className="mt-0.5 text-[12px] leading-relaxed text-neutral-600">
                          {c.summary}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {groupIndicators.length > 0 && (
                <div className="mt-6">
                  <div className="text-[10px] uppercase tracking-[0.18em] text-neutral-500">
                    Linked indicators · {groupIndicators.length}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {groupIndicators.map((i) => (
                      <Link
                        key={i.id}
                        href={`/indicators/${i.id}`}
                        className="font-mono text-[11px] text-neutral-700 rounded-md border border-neutral-200 bg-white px-2 py-1 hover:border-neutral-300 hover:bg-neutral-50"
                      >
                        {i.value.length > 24 ? i.value.slice(0, 22) + "…" : i.value}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline gap-3">
      <span className="text-[10px] uppercase tracking-[0.18em] text-neutral-500 shrink-0 w-20">
        {label}
      </span>
      <span className="text-neutral-900">{value}</span>
    </div>
  );
}
