// Workbench — where work happens. Indicators, cases, deep search.
// Detail surfaces open as panels (panel-reveal pattern, per ui-vocabulary.md).
//
// The smart-search bar lives at this level (not inside the Search tab) so it's
// the first thing the analyst sees on any workbench surface. Submitting routes
// to /workbench/search?q=… which interprets the query and renders results +
// facets. This makes search the entry point, not a tab the analyst has to find.

"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { CornerDownLeft, Sparkles } from "lucide-react";

const TABS = [
  { href: "/workbench/triage", label: "Triage" },
  { href: "/workbench/indicators", label: "Indicators" },
  { href: "/workbench/cases", label: "Cases" },
  { href: "/workbench/search", label: "Search" },
];

export default function WorkbenchLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const params = useSearchParams();

  // The bar mirrors the URL `q` param so a deep link or back-button keeps the
  // analyst in the same query state.
  const urlQ = params.get("q") ?? "";
  const [draft, setDraft] = useState(urlQ);
  useEffect(() => {
    setDraft(urlQ);
  }, [urlQ]);

  function submit() {
    const q = draft.trim();
    if (!q) {
      router.push("/workbench/search");
      return;
    }
    const sp = new URLSearchParams();
    sp.set("q", q);
    router.push(`/workbench/search?${sp.toString()}`);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header>
        <div className="text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">Workbench</div>
        <h1 className="mt-2 text-[28px] leading-[1.1] font-medium tracking-[-0.02em] text-[#D6D8D8]">
          Where work happens
        </h1>
      </header>

      {/* Global smart-search bar (§12 entry point on every workbench surface) */}
      <div className="rounded-2xl border border-white/10 bg-card p-2 shadow-sm">
        <div className="relative">
          <Sparkles className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D6D8D8]/45" />
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submit();
              }
            }}
            placeholder='Search anything — “high-confidence IPs we’ve seen internally in the last 24 hours”, an indicator value, a campaign name…'
            className="h-12 pl-11 pr-32 text-[14px] bg-transparent border-0 focus-visible:ring-0 focus-visible:ring-offset-0"
          />
          <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
            {draft && (
              <button
                onClick={submit}
                className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-[#D6D8D8]/30 bg-white/[0.04] px-3 py-1 text-[11px] text-[#D6D8D8] hover:border-[#D6D8D8]/60"
              >
                Search
                <CornerDownLeft className="h-3 w-3" />
              </button>
            )}
            {!draft && (
              <span className="text-[10px] uppercase tracking-widest text-[#D6D8D8]/40">
                press <kbd className="rounded border border-white/10 px-1 py-0.5 font-mono text-[10px]">enter</kbd> to search
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 px-3 pt-2 pb-1 text-[10px] text-[#D6D8D8]/45">
          <span className="uppercase tracking-widest">Try</span>
          {EXAMPLE_QUERIES.map((q) => (
            <button
              key={q}
              onClick={() => {
                setDraft(q);
                const sp = new URLSearchParams();
                sp.set("q", q);
                router.push(`/workbench/search?${sp.toString()}`);
              }}
              className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] text-[#D6D8D8]/65 hover:border-white/25 hover:text-[#D6D8D8]"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      <nav role="tablist" className="flex items-center gap-1 border-b border-white/10 -mb-px">
        {TABS.map((t) => {
          const active = pathname === t.href || pathname.startsWith(`${t.href}/`);
          return (
            <Link
              key={t.href}
              href={t.href}
              role="tab"
              aria-selected={active}
              className={cn(
                "border-b-2 px-3 py-2.5 text-[13px] transition-colors -mb-px",
                active
                  ? "border-[#D6D8D8] text-[#D6D8D8]"
                  : "border-transparent text-[#D6D8D8]/55 hover:text-[#D6D8D8]"
              )}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>

      <div>{children}</div>
    </div>
  );
}

// Three short prompts that show the bar's range — natural language, value
// lookup, attribute-based. Picked to be obvious from a cold-open demo.
const EXAMPLE_QUERIES = [
  "internally observed last 24h",
  "phishing infrastructure",
  "mass scanners",
];
