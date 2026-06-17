"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useStore, useSourcesMap } from "@/lib/store";
import { canSubmit } from "@/lib/rbac";
import { computeVerdict, verdictChipProps } from "@/lib/scoring";
import { ScoreChip } from "@/components/design-system";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn, relativeTime } from "@/lib/utils";
import { IndicatorDetailPanel } from "./indicator-detail-panel";
import { ExportMenu } from "@/components/export/export-menu";
import { indicatorColumns } from "@/lib/export";
import { TEACHING_KEYS } from "@/lib/teaching-state";
import {
  TeachingCard,
  TeachingLink,
  TeachingStep,
} from "@/components/teaching/teaching-card";
import { Plus, Search, X, Inbox } from "lucide-react";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { EmptyState } from "@/components/onboarding/empty-state";

// Workbench › Indicators — list left, detail panel right (panel-reveal).
// Selecting an indicator does not navigate; it updates ?selected= so the list
// stays visible and filters preserved (panel-reveal contract).
export default function WorkbenchIndicatorsTab() {
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const sourcesById = useSourcesMap();
  const threatGroups = useStore((s) => s.threatGroups);
  const currentUser = useStore((s) => s.currentUser());
  const router = useRouter();
  const params = useSearchParams();
  const selectedId = params.get("selected") ?? undefined;
  const submitAllowed = canSubmit(currentUser);

  const [q, setQ] = useState("");
  const [state, setState] = useState<"all" | "published" | "provisional" | "deprecated">("all");
  const [type, setType] = useState<string>("all");

  const filtered = indicators.filter((i) => {
    if (state !== "all" && i.state !== state) return false;
    if (type !== "all" && i.type !== type) return false;
    if (q && !`${i.value} ${i.activityClass} ${i.tags.join(" ")}`.toLowerCase().includes(q.toLowerCase()))
      return false;
    return true;
  });

  const exportColumns = useMemo(
    () => indicatorColumns(evidence, sourcesById, threatGroups),
    [evidence, sourcesById, threatGroups]
  );

  function select(id: string | undefined) {
    const sp = new URLSearchParams(params.toString());
    if (id) sp.set("selected", id);
    else sp.delete("selected");
    router.replace(`/workbench/indicators${sp.toString() ? `?${sp.toString()}` : ""}`, {
      scroll: false,
    });
  }

  return (
    <div
      className={cn(
        "grid gap-6",
        selectedId
          ? "grid-cols-1 xl:grid-cols-[1fr_440px]"
          : "grid-cols-1 xl:grid-cols-[1fr_300px]"
      )}
    >
      <section className="space-y-5 min-w-0">
        <header className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2">
            <h2 className="text-[20px] font-medium text-[#D6D8D8]">Your indicator inventory</h2>
            <TooltipInfo>
              Every IP, domain, URL, and hash currently tracked in your tenant, with the verdict
              the platform has assembled for each one. Filter by state or type, or use the smart-
              search bar above for free-text queries.
            </TooltipInfo>
          </div>
          <p className="text-[13px] text-[#D6D8D8]/70">
            Everything you&apos;re tracking. Click any row for the full detail.
          </p>
        </header>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-[15px] text-[#D6D8D8]/70">
            <span className="font-mono tabular-nums text-[#D6D8D8]">{filtered.length}</span> of{" "}
            <span className="font-mono tabular-nums text-[#D6D8D8]">{indicators.length}</span> indicators
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ExportMenu
              rows={filtered}
              columns={exportColumns}
              filenameStem="indicators"
              sheetName="Indicators"
              auditResourceKind="indicator"
            />
            {submitAllowed && (
              <Link
                href="/profile/submit-indicator"
                className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-transparent px-3 py-1.5 text-[13px] text-[#D6D8D8]/85 hover:border-white/25 hover:text-[#D6D8D8]"
              >
                <Plus className="h-3 w-3" />
                Submit indicator
              </Link>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#D6D8D8]/65" />
            <Input
              placeholder="Filter value, activity, tag…"
              className="h-10 pl-9 text-[15px]"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <Select value={state} onValueChange={(v) => setState(v as typeof state)}>
            <SelectTrigger className="h-10 w-40 text-[15px]">
              <SelectValue placeholder="State" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All states</SelectItem>
              <SelectItem value="published">Published</SelectItem>
              <SelectItem value="provisional">Provisional</SelectItem>
              <SelectItem value="deprecated">Deprecated</SelectItem>
            </SelectContent>
          </Select>
          <Select value={type} onValueChange={(v) => setType(v)}>
            <SelectTrigger className="h-10 w-40 text-[15px]">
              <SelectValue placeholder="Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              <SelectItem value="ip">IP</SelectItem>
              <SelectItem value="domain">Domain</SelectItem>
              <SelectItem value="url">URL</SelectItem>
              <SelectItem value="hash_sha256">SHA-256</SelectItem>
              <SelectItem value="hash_md5">MD5</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="overflow-hidden rounded-xl border border-white/10 bg-card">
          {indicators.length === 0 ? (
            <EmptyState
              icon={Inbox}
              title="Inventory is empty"
              description="Indicators appear after you connect a threat intel feed and run a sync, or when analysts submit IOCs."
              action={{ label: "Connect a feed", href: "/profile/integrations/setup" }}
              className="border-0 bg-transparent"
            />
          ) : (
          <ul className="divide-y divide-white/[0.06]">
            {filtered.map((i) => {
              const ev = evidence.filter((e) => e.subjectId === i.id);
              const verdict = computeVerdict(i, ev, sourcesById);
              const isSelected = selectedId === i.id;
              return (
                <li key={i.id}>
                  <button
                    type="button"
                    onClick={() => select(isSelected ? undefined : i.id)}
                    className={cn(
                      "w-full grid grid-cols-[1fr_auto] gap-3 items-center px-5 py-3 text-left transition-colors",
                      isSelected ? "bg-white/[0.04]" : "hover:bg-white/[0.03]"
                    )}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[15px] font-medium text-[#D6D8D8] truncate">
                          {i.value}
                        </span>
                        <Badge variant="outline" className="text-[12px] uppercase tracking-widest">
                          {i.type}
                        </Badge>
                        {i.state !== "published" && (
                          <Badge variant="secondary" className="text-[12px] uppercase tracking-widest">
                            {i.state}
                          </Badge>
                        )}
                      </div>
                      <div className="mt-1 text-[13px] text-[#D6D8D8]/70">
                        {relativeTime(i.createdAt)} · {ev.length} evidence ·{" "}
                        <span className="capitalize">{i.activityClass.replace(/_/g, " ")}</span>
                      </div>
                    </div>
                    <ScoreChip {...verdictChipProps(verdict)} variant="compact" />
                  </button>
                </li>
              );
            })}
            {filtered.length === 0 && (
              <li className="px-5 py-16 text-center">
                <div className="text-[14px] font-medium text-[#D6D8D8]">No indicators match.</div>
                <p className="mx-auto mt-2 max-w-md text-[14px] text-[#D6D8D8]/70">
                  Adjust the filters or clear the query. Low-relevance items stay in inventory but
                  aren&apos;t shoved at the analyst by default.
                </p>
              </li>
            )}
          </ul>
          )}
        </div>
      </section>

      {!selectedId && (
        <aside className="xl:sticky xl:top-[88px] xl:self-start">
          <TeachingCard teachingKey={TEACHING_KEYS.indicatorsList} title="Pick an indicator to inspect">
            <TeachingStep n={1}>
              Click any row in the list — the detail panel opens on the right without losing your
              filters.
            </TeachingStep>
            <TeachingStep n={2}>
              Scores are always inspectable. Expand <strong className="font-medium text-[#D6D8D8]">Evidence trail</strong>{" "}
              in the panel to see why.
            </TeachingStep>
            <TeachingStep n={3}>
              Need a new IOC? <TeachingLink href="/profile/submit-indicator">Submit one</TeachingLink>{" "}
              or run a <TeachingLink href="/workbench/search">search</TeachingLink>.
            </TeachingStep>
          </TeachingCard>
        </aside>
      )}

      {selectedId && (
        <aside className="xl:sticky xl:top-[88px] xl:h-[calc(100vh-96px)] overflow-hidden">
          <div className="h-full overflow-y-auto rounded-xl border border-white/10 bg-card">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
              <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">Detail</div>
              <button
                type="button"
                onClick={() => select(undefined)}
                aria-label="Close panel"
                className="rounded-md p-1 text-[#D6D8D8]/65 hover:bg-white/[0.06] hover:text-[#D6D8D8]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <IndicatorDetailPanel id={selectedId} />
          </div>
        </aside>
      )}
    </div>
  );
}
