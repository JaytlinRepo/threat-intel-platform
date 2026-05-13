"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useStore, useSourcesMap } from "@/lib/store";
import { computeVerdict, verdictChipProps } from "@/lib/scoring";
import { ScoreChip } from "@/components/design-system";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn, relativeTime } from "@/lib/utils";
import { Search, X } from "lucide-react";

export default function WorkbenchCasesTab() {
  const cases = useStore((s) => s.cases);
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const sources = useSourcesMap();
  const users = useStore((s) => s.users);
  const irs = useStore((s) => s.intelligenceRequirements);
  const router = useRouter();
  const params = useSearchParams();
  const selectedId = params.get("selected") ?? undefined;
  const selected = cases.find((c) => c.id === selectedId);

  const [q, setQ] = useState("");
  const filtered = cases.filter((c) =>
    c.title.toLowerCase().includes(q.toLowerCase()) || c.summary.toLowerCase().includes(q.toLowerCase())
  );

  function select(id: string | undefined) {
    const sp = new URLSearchParams(params.toString());
    if (id) sp.set("selected", id);
    else sp.delete("selected");
    router.replace(`/workbench/cases${sp.toString() ? `?${sp.toString()}` : ""}`, { scroll: false });
  }

  const caseIndicators = selected ? indicators.filter((i) => selected.indicatorIds.includes(i.id)) : [];

  return (
    <div className={cn("grid gap-6", selected ? "grid-cols-1 xl:grid-cols-[400px_1fr]" : "grid-cols-1")}>
      <section className="space-y-4 min-w-0">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#D6D8D8]/40" />
          <Input
            placeholder="Filter cases…"
            className="h-10 pl-9 text-[13px]"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <ul className="space-y-2">
          {filtered.map((c) => {
            const owner = users.find((u) => u.id === c.assignedTo);
            const isSelected = selectedId === c.id;
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => select(isSelected ? undefined : c.id)}
                  className={cn(
                    "w-full text-left rounded-xl border bg-card p-4 transition-colors",
                    isSelected
                      ? "border-[#D6D8D8] ring-1 ring-[#D6D8D8]/10"
                      : "border-white/10 hover:border-white/15 hover:bg-white/[0.03]"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-[14px] font-medium text-[#D6D8D8]">{c.title}</h3>
                    <Badge
                      variant={
                        c.status === "closed_confirmed"
                          ? "secondary"
                          : c.status === "in_progress"
                          ? "default"
                          : "outline"
                      }
                      className="text-[10px] uppercase tracking-widest shrink-0"
                    >
                      {c.status.replace(/_/g, " ")}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[12px] text-[#D6D8D8]/65 line-clamp-2">{c.summary}</p>
                  <div className="mt-2 flex items-center gap-2 text-[11px] text-[#D6D8D8]/55">
                    <span>{owner?.fullName}</span>
                    <span className="text-[#D6D8D8]/25">·</span>
                    <span>{c.indicatorIds.length} indicator{c.indicatorIds.length === 1 ? "" : "s"}</span>
                    <span className="text-[#D6D8D8]/25">·</span>
                    <span>{relativeTime(c.createdAt)}</span>
                  </div>
                </button>
              </li>
            );
          })}
          {filtered.length === 0 && (
            <li className="rounded-xl border border-dashed border-white/15 p-8 text-center text-[13px] text-[#D6D8D8]/55">
              No cases match.
            </li>
          )}
        </ul>
      </section>

      {selected && (
        <aside className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">Case</div>
              <h2 className="mt-1 text-[20px] font-medium tracking-tight text-[#D6D8D8]">
                {selected.title}
              </h2>
              <div className="mt-1 text-[12px] text-[#D6D8D8]/55">
                {users.find((u) => u.id === selected.assignedTo)?.fullName} ·{" "}
                {relativeTime(selected.createdAt)} ·{" "}
                <Badge variant="outline" className="text-[10px] uppercase tracking-widest">
                  {selected.status.replace(/_/g, " ")}
                </Badge>
              </div>
            </div>
            <button
              type="button"
              onClick={() => select(undefined)}
              aria-label="Close case"
              className="rounded-md p-1 text-[#D6D8D8]/40 hover:bg-white/[0.06] hover:text-[#D6D8D8]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="rounded-xl border border-white/10 bg-card p-5">
            <div className="text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">Summary</div>
            <p className="mt-2 text-[13px] leading-relaxed text-[#D6D8D8]/80">{selected.summary}</p>
            {selected.intelligenceRequirementIds.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1">
                {selected.intelligenceRequirementIds.map((id) => {
                  const ir = irs.find((x) => x.id === id);
                  return ir ? (
                    <Badge key={id} variant="outline" className="text-[10px]">
                      {ir.pir}
                    </Badge>
                  ) : null;
                })}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-white/10 bg-card p-5">
            <div className="text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
              Indicators · {caseIndicators.length}
            </div>
            <ul className="mt-3 space-y-2">
              {caseIndicators.map((i) => {
                const ev = evidence.filter((e) => e.subjectId === i.id);
                const v = computeVerdict(i, ev, sources);
                return (
                  <li key={i.id}>
                    <Link
                      href={`/workbench/indicators?selected=${i.id}`}
                      className="flex items-center justify-between gap-3 rounded-md border border-white/10 bg-card px-3 py-2 hover:bg-white/[0.04]"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-[12px] text-[#D6D8D8] truncate">
                          {i.value}
                        </div>
                        <div className="text-[10px] text-[#D6D8D8]/55 capitalize">
                          {i.activityClass.replace(/_/g, " ")}
                        </div>
                      </div>
                      <ScoreChip {...verdictChipProps(v)} variant="compact" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>
      )}
    </div>
  );
}
