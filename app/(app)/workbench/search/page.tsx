"use client";
import { useState } from "react";
import { Sparkles, Search, ArrowRight } from "lucide-react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

// Workbench › Search — investigative search surface (not the ⌘K navigation palette).
// Smart bar + faceted filters + results as a working list. Mocked NL → structured
// query translation. The ⌘K palette is for jumping to entities; this is for
// working with a result set over time.

const EXAMPLES = [
  {
    natural: "APT29 indicators seen in the last 7 days",
    structured: 'threat_group:APT29 AND observed:[now-7d TO now] AND internal_observation:true',
  },
  {
    natural: "high-reliability sources reporting on volt typhoon",
    structured: 'source.reliability:>0.8 AND threat_group:"Volt Typhoon"',
  },
  {
    natural: "phishing IPs without GreyNoise classification",
    structured: 'activity:phishing_infrastructure AND NOT has_evidence:greynoise_classification',
  },
];

export default function WorkbenchSearchTab() {
  const indicators = useStore((s) => s.indicators);
  const [q, setQ] = useState("");
  const [structured, setStructured] = useState<string | null>(null);

  function setExample(ex: (typeof EXAMPLES)[number]) {
    setQ(ex.natural);
    setStructured(ex.structured);
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-6">
      <aside className="space-y-5">
        <div>
          <div className="text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">Facets</div>
          <div className="mt-2 space-y-3">
            <Facet label="Type">
              {["ip", "domain", "url", "hash"].map((x) => (
                <FacetItem key={x} label={x.toUpperCase()} count={Math.floor(Math.random() * 8) + 1} />
              ))}
            </Facet>
            <Facet label="Activity">
              {["c2", "phishing", "credential_harvesting", "scanning"].map((x) => (
                <FacetItem key={x} label={x.replace(/_/g, " ")} count={Math.floor(Math.random() * 8) + 1} />
              ))}
            </Facet>
            <Facet label="Source category">
              {["internal", "feed", "partner", "open_source"].map((x) => (
                <FacetItem key={x} label={x.replace(/_/g, " ")} count={Math.floor(Math.random() * 5) + 1} />
              ))}
            </Facet>
          </div>
        </div>
      </aside>

      <section className="space-y-5 min-w-0">
        <div>
          <div className="relative">
            <Sparkles className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D6D8D8]/40" />
            <Input
              placeholder="Ask in natural language — “APT29 in the last 7 days”…"
              className="h-12 pl-10 text-[15px]"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setStructured(null);
              }}
            />
          </div>
          {structured && (
            <div className="mt-2 flex items-center gap-2 rounded-md border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px]">
              <span className="text-[#D6D8D8]/55">Structured →</span>
              <code className="font-mono text-[#D6D8D8] break-all">{structured}</code>
            </div>
          )}
        </div>

        {!structured && (
          <div>
            <div className="text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">Try</div>
            <div className="mt-2 space-y-2">
              {EXAMPLES.map((ex) => (
                <button
                  key={ex.natural}
                  type="button"
                  onClick={() => setExample(ex)}
                  className="flex w-full items-center justify-between rounded-md border border-white/10 bg-card px-3 py-2 text-left text-[13px] text-[#D6D8D8]/80 hover:border-white/15 hover:bg-white/[0.04]"
                >
                  <span>{ex.natural}</span>
                  <ArrowRight className="h-3 w-3 text-[#D6D8D8]/40" />
                </button>
              ))}
            </div>
          </div>
        )}

        {structured && (
          <div className="rounded-xl border border-white/10 bg-card">
            <div className="border-b border-white/10 px-5 py-3 text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
              Results · {Math.min(indicators.length, 6)} matches
            </div>
            <ul className="divide-y divide-white/[0.06]">
              {indicators.slice(0, 6).map((i) => (
                <li key={i.id}>
                  <Link
                    href={`/workbench/indicators?selected=${i.id}`}
                    className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-white/[0.03]"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-[13px] text-[#D6D8D8] truncate">
                        {i.value}
                      </div>
                      <div className="text-[11px] text-[#D6D8D8]/55 capitalize">
                        {i.activityClass.replace(/_/g, " ")}
                      </div>
                    </div>
                    <Badge variant="outline" className="text-[10px] uppercase tracking-widest">
                      {i.type}
                    </Badge>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="rounded-md border border-dashed border-white/15 bg-amber-50/40 px-4 py-3 text-[12px] text-[#D6D8D8]/80">
          <span className="font-semibold text-[#D6D8D8]">Search vs. ⌘K.</span>{" "}
          The ⌘K palette in the top bar is for <em>jumping</em> to entities. This page is for{" "}
          <em>working with</em> result sets — saved searches, faceted filters, structured queries.
        </div>
      </section>
    </div>
  );
}

function Facet({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-md border border-white/10 bg-card p-3">
      <div className="text-[11px] font-medium text-[#D6D8D8]/80">{label}</div>
      <div className="mt-1.5 space-y-1">{children}</div>
    </div>
  );
}

function FacetItem({ label, count }: { label: string; count: number }) {
  return (
    <label className="flex items-center justify-between text-[12px] text-[#D6D8D8]/65">
      <span className="inline-flex items-center gap-2 capitalize">
        <input type="checkbox" className="rounded border-white/15" />
        {label}
      </span>
      <span className="font-mono tabular-nums text-[10px] text-[#D6D8D8]/40">{count}</span>
    </label>
  );
}
