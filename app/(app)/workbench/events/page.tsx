"use client";

import { useMemo } from "react";
import { ActivityRow } from "@/components/activity/activity-row";
import { useWorkbenchListQuery } from "@/components/workbench/workbench-query-context";
import { filterPlatformEvents } from "@/lib/workbench-entity-search";
import { useEntitySearchInterpretation } from "@/lib/use-entity-search-interpretation";
import { useStore } from "@/lib/store";
import { TooltipInfo } from "@/components/ui/tooltip-info";

export default function WorkbenchEventsPage() {
  const events = useStore((s) => s.events);
  const users = useStore((s) => s.users);
  const listQuery = useWorkbenchListQuery();
  const { query: parsedQuery } = useEntitySearchInterpretation(listQuery, "/workbench/events");

  const filtered = useMemo(
    () => filterPlatformEvents(events, users, parsedQuery),
    [events, users, parsedQuery]
  );

  const sorted = useMemo(
    () => [...filtered].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()),
    [filtered]
  );

  return (
    <div className="space-y-5">
      <header className="space-y-1.5 max-w-2xl">
        <div className="flex items-center gap-2">
          <h2 className="text-[20px] font-medium text-[#D6D8D8]">Events</h2>
          <TooltipInfo>
            Platform activity — submissions, enrichments, case changes, and integration events.
            Filter with the search bar above.
          </TooltipInfo>
        </div>
        <p className="text-[13px] text-[#D6D8D8]/70">
          <span className="font-mono tabular-nums text-[#D6D8D8]">{sorted.length}</span> of{" "}
          <span className="font-mono tabular-nums text-[#D6D8D8]">{events.length}</span> events
          {listQuery && (
            <span className="text-[#D6D8D8]/65"> matching &ldquo;{listQuery}&rdquo;</span>
          )}
        </p>
      </header>

      <ul className="space-y-2">
        {sorted.map((e) => (
          <li key={e.id}>
            <ActivityRow event={e} users={users} />
          </li>
        ))}
        {sorted.length === 0 && (
          <li className="rounded-xl border border-white/10 bg-card p-6 text-center text-[14px] text-[#D6D8D8]/70">
            {listQuery
              ? `No events match "${listQuery}". Try the search bar above.`
              : "No platform events yet."}
          </li>
        )}
      </ul>
    </div>
  );
}
