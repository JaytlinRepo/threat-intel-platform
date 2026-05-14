// Workbench — where work happens. Indicators, cases, deep search.
// Detail surfaces open as panels (panel-reveal pattern, per ui-vocabulary.md).

"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/workbench/triage", label: "Triage" },
  { href: "/workbench/indicators", label: "Indicators" },
  { href: "/workbench/cases", label: "Cases" },
  { href: "/workbench/search", label: "Search" },
];

export default function WorkbenchLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header>
        <div className="text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">Workbench</div>
        <h1 className="mt-2 text-[28px] leading-[1.1] font-medium tracking-[-0.02em] text-[#D6D8D8]">
          Where work happens
        </h1>
      </header>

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
