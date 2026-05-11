"use client";
import { useState } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { computeVerdict } from "@/lib/scoring";
import { VerdictBar } from "@/components/verdict/verdict-bar";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn, relativeTime } from "@/lib/utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search } from "lucide-react";

export default function IndicatorsPage() {
  const { indicators, evidence, sources } = useStore();
  const sourcesById = useStore((s) => s.sourcesById());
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
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Indicators</h1>
          <p className="text-sm text-muted-foreground">
            Searchable inventory. Every record carries evidence with chain of custody.
          </p>
        </div>
        <Link href="/submit" className="rounded-md border bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/90">
          + Submit indicator
        </Link>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search value, activity, tag…"
            className="pl-8"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <Select value={state} onValueChange={(v) => setState(v as typeof state)}>
          <SelectTrigger className="w-40"><SelectValue placeholder="State" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All states</SelectItem>
            <SelectItem value="published">Published</SelectItem>
            <SelectItem value="provisional">Provisional</SelectItem>
            <SelectItem value="deprecated">Deprecated</SelectItem>
          </SelectContent>
        </Select>
        <Select value={type} onValueChange={(v) => setType(v)}>
          <SelectTrigger className="w-40"><SelectValue placeholder="Type" /></SelectTrigger>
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

      <div className="panel overflow-hidden">
        <div className="grid grid-cols-[2fr_120px_140px_180px_180px] gap-3 border-b px-4 py-2 text-[10px] uppercase tracking-widest text-muted-foreground">
          <div>Indicator</div>
          <div>Type</div>
          <div>State</div>
          <div>Activity</div>
          <div>Verdict</div>
        </div>
        <ul className="divide-y divide-border/60">
          {filtered.map((i) => {
            const ev = evidence.filter((e) => e.subjectId === i.id);
            const verdict = computeVerdict(i, ev, sourcesById);
            return (
              <li key={i.id}>
                <Link
                  href={`/indicators/${i.id}`}
                  className="grid grid-cols-[2fr_120px_140px_180px_180px] gap-3 row-hover items-center px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="ind-value font-medium truncate">{i.value}</div>
                    <div className="text-[10px] text-muted-foreground">{relativeTime(i.createdAt)} · {ev.length} evidence</div>
                  </div>
                  <Badge variant="outline" className="text-[10px] uppercase w-fit">{i.type}</Badge>
                  <div className="flex items-center gap-2">
                    <Badge variant={i.state === "published" ? "secondary" : "outline"} className="text-[10px] uppercase">
                      {i.state}
                    </Badge>
                    <Badge variant="outline" className={cn("text-[10px]", tlpClass(i.sensitivity))}>{i.sensitivity.replace("TLP:", "")}</Badge>
                  </div>
                  <span className="text-xs capitalize">{i.activityClass.replace(/_/g, " ")}</span>
                  <VerdictBar verdict={verdict} compact />
                </Link>
              </li>
            );
          })}
          {filtered.length === 0 && (
            <li className="p-8 text-center text-sm text-muted-foreground">No indicators match.</li>
          )}
        </ul>
      </div>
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
