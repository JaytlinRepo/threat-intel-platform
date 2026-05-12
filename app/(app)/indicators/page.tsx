"use client";
import { useState } from "react";
import Link from "next/link";
import { useStore, useSourcesMap } from "@/lib/store";
import { computeVerdict } from "@/lib/scoring";
import { VerdictBar } from "@/components/verdict/verdict-bar";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn, relativeTime } from "@/lib/utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, Plus } from "lucide-react";

export default function IndicatorsPage() {
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const sourcesById = useSourcesMap();
  const [q, setQ] = useState("");
  const [state, setState] = useState<"all" | "published" | "provisional" | "deprecated">("all");
  const [type, setType] = useState<string>("all");

  const filtered = indicators.filter((i) => {
    if (state !== "all" && i.state !== state) return false;
    if (type !== "all" && i.type !== type) return false;
    if (q && !`${i.value} ${i.activityClass} ${i.tags.join(" ")}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="text-[13px] text-neutral-500">
          <span className="font-mono tabular-nums text-neutral-900">{filtered.length}</span> of{" "}
          <span className="font-mono tabular-nums text-neutral-900">{indicators.length}</span> indicators
        </div>
        <Link
          href="/submit"
          className="inline-flex items-center gap-2 rounded-md bg-neutral-900 px-4 py-2 text-[13px] font-semibold uppercase tracking-[0.12em] text-white hover:bg-neutral-800"
        >
          <Plus className="h-3.5 w-3.5" />
          Submit indicator
        </Link>
      </section>

      <section className="space-y-6">
        <div className="flex flex-wrap gap-3">
          <div className="relative min-w-[280px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <Input
              placeholder="Search value, activity, tag…"
              className="h-11 pl-10 text-[14px]"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <Select value={state} onValueChange={(v) => setState(v as typeof state)}>
            <SelectTrigger className="h-11 w-44 text-[14px]">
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
            <SelectTrigger className="h-11 w-44 text-[14px]">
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

        <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
          <div className="grid grid-cols-[2fr_120px_160px_180px_200px] gap-3 border-b border-neutral-200 bg-neutral-50/60 px-5 py-3 text-[10px] uppercase tracking-[0.18em] text-neutral-500">
            <div>Indicator</div>
            <div>Type</div>
            <div>State</div>
            <div>Activity</div>
            <div>Verdict</div>
          </div>
          <ul className="divide-y divide-neutral-100">
            {filtered.map((i) => {
              const ev = evidence.filter((e) => e.subjectId === i.id);
              const verdict = computeVerdict(i, ev, sourcesById);
              return (
                <li key={i.id}>
                  <Link
                    href={`/indicators/${i.id}`}
                    className="grid grid-cols-[2fr_120px_160px_180px_200px] gap-3 items-center px-5 py-4 hover:bg-neutral-50/60 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="ind-value font-medium truncate text-neutral-900">{i.value}</div>
                      <div className="mt-1 text-[11px] text-neutral-500">
                        {relativeTime(i.createdAt)} · {ev.length} evidence
                      </div>
                    </div>
                    <Badge variant="outline" className="text-[10px] uppercase tracking-widest w-fit">
                      {i.type}
                    </Badge>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant={i.state === "published" ? "secondary" : "outline"}
                        className="text-[10px] uppercase tracking-widest"
                      >
                        {i.state}
                      </Badge>
                      <Badge variant="outline" className={cn("text-[10px]", tlpClass(i.sensitivity))}>
                        {i.sensitivity.replace("TLP:", "")}
                      </Badge>
                    </div>
                    <span className="text-[13px] capitalize text-neutral-700">
                      {i.activityClass.replace(/_/g, " ")}
                    </span>
                    <VerdictBar verdict={verdict} compact />
                  </Link>
                </li>
              );
            })}
            {filtered.length === 0 && (
              <li className="px-5 py-16 text-center">
                <div className="text-[14px] font-medium text-neutral-900">No indicators match.</div>
                <p className="mx-auto mt-2 max-w-md text-[13px] text-neutral-500">
                  Adjust the filters or clear the query. Volume is shown but never weighted — the
                  full inventory remains searchable from this page.
                </p>
              </li>
            )}
          </ul>
        </div>
      </section>
    </div>
  );
}

function tlpClass(s: string): string {
  if (s.startsWith("TLP:CLEAR")) return "tlp-clear";
  if (s.startsWith("TLP:GREEN")) return "tlp-green";
  if (s.startsWith("TLP:AMBER")) return "tlp-amber";
  if (s.startsWith("TLP:RED")) return "tlp-red";
  return "";
}
