"use client";

import { useMemo } from "react";
import { EntityLink } from "@/components/shell/entity-overlay";
import { useWorkbenchListQuery } from "@/components/workbench/workbench-query-context";
import { filterCampaigns } from "@/lib/workbench-entity-search";
import { useEntitySearchInterpretation } from "@/lib/use-entity-search-interpretation";
import { useStore } from "@/lib/store";
import { relativeTime } from "@/lib/utils";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { ChevronRight } from "lucide-react";

export default function WorkbenchCampaignsPage() {
  const campaigns = useStore((s) => s.campaigns);
  const groups = useStore((s) => s.threatGroups);
  const indicators = useStore((s) => s.indicators);
  const listQuery = useWorkbenchListQuery();
  const { query: parsedQuery } = useEntitySearchInterpretation(listQuery, "/workbench/campaigns");

  const filtered = useMemo(
    () => filterCampaigns(campaigns, groups, parsedQuery),
    [campaigns, groups, parsedQuery]
  );

  return (
    <div className="space-y-5">
      <header className="space-y-1.5 max-w-2xl">
        <div className="flex items-center gap-2">
          <h2 className="text-[20px] font-medium text-[#D6D8D8]">Campaigns</h2>
          <TooltipInfo>
            Named attack waves and operations linked to threat groups and indicators. Filter with
            the search bar above.
          </TooltipInfo>
        </div>
        <p className="text-[13px] text-[#D6D8D8]/70">
          <span className="font-mono tabular-nums text-[#D6D8D8]">{filtered.length}</span> of{" "}
          <span className="font-mono tabular-nums text-[#D6D8D8]">{campaigns.length}</span>{" "}
          campaigns
          {listQuery && (
            <span className="text-[#D6D8D8]/65"> matching &ldquo;{listQuery}&rdquo;</span>
          )}
        </p>
      </header>

      <ul className="space-y-2">
        {filtered.map((c) => {
          const group = groups.find((g) => g.id === c.threatGroupId);
          const linkedIndicators = indicators.filter((i) => i.campaignIds.includes(c.id));
          return (
            <li key={c.id}>
              <div className="rounded-xl border border-white/10 bg-card p-4">
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-[15px] font-medium text-[#D6D8D8]">{c.name}</div>
                    <p className="mt-1 text-[13px] text-[#D6D8D8]/70 line-clamp-2">{c.summary}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#D6D8D8]/70">
                      {group && (
                        <>
                          <EntityLink
                            kind="threat_group"
                            id={group.id}
                            className="text-[#D6D8D8] hover:underline"
                          >
                            {group.canonicalName}
                          </EntityLink>
                          <span className="text-[#D6D8D8]/55">·</span>
                        </>
                      )}
                      <span>
                        Started {relativeTime(c.startedAt)}
                        {c.endedAt ? ` · ended ${relativeTime(c.endedAt)}` : " · active"}
                      </span>
                      <span className="text-[#D6D8D8]/55">·</span>
                      <span>
                        <span className="font-mono tabular-nums text-[#D6D8D8]/80">
                          {linkedIndicators.length}
                        </span>{" "}
                        linked indicator{linkedIndicators.length === 1 ? "" : "s"}
                      </span>
                    </div>
                  </div>
                  {group && (
                    <EntityLink
                      kind="threat_group"
                      id={group.id}
                      className="mt-1 flex shrink-0 items-center text-[#D6D8D8]/65 hover:text-[#D6D8D8]"
                      aria-label={`Open ${group.canonicalName}`}
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </EntityLink>
                  )}
                </div>
              </div>
            </li>
          );
        })}
        {filtered.length === 0 && (
          <li className="rounded-xl border border-white/10 bg-card p-6 text-center text-[14px] text-[#D6D8D8]/70">
            {listQuery
              ? `No campaigns match "${listQuery}". Try the search bar above.`
              : "No campaigns in your tenant yet."}
          </li>
        )}
      </ul>
    </div>
  );
}
