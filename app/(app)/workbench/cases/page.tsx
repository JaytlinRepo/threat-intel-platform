"use client";

// Cases (§9) — the analytical workspace.
//
// Layout: list on the left, detail panel on the right. Detail panel renders the
// case structure from §9.3 top-to-bottom — header, summary, indicators, evidence
// timeline, notes, actions, related entities. New cases pick from §9.8 templates.
//
// Two screens visible at once is the §9.7 "two-screen rule" — the analyst doesn't
// navigate away to read evidence or write notes; both happen inline. Indicator
// detail opens in its own panel-reveal (see the indicators tab).

import { useRouter, useSearchParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { CasesListPanel } from "@/components/cases/cases-list-panel";
import { CaseDetailPanel } from "@/components/cases/case-detail-panel";

export default function WorkbenchCasesTab() {
  const cases = useStore((s) => s.cases);
  const router = useRouter();
  const params = useSearchParams();
  const selectedId = params.get("selected") ?? undefined;
  const selected = cases.find((c) => c.id === selectedId);

  function select(id: string | undefined) {
    const sp = new URLSearchParams(params.toString());
    if (id) sp.set("selected", id);
    else sp.delete("selected");
    router.replace(`/workbench/cases${sp.toString() ? `?${sp.toString()}` : ""}`, {
      scroll: false,
    });
  }

  return (
    <div className={cn("grid min-w-0 gap-3", selected ? "grid-cols-1 xl:grid-cols-[360px_minmax(0,1fr)]" : "grid-cols-1")}>
      <CasesListPanel selectedId={selectedId} onSelect={select} />
      {selected && <CaseDetailPanel c={selected} onClose={() => select(undefined)} />}
    </div>
  );
}
