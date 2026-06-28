// Intelligence — reference and context. Threat groups (default), sources, IRs,
// graph. Investigative, not administrative.

"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { IntelligencePreviewHydrator } from "@/components/intelligence/intelligence-preview-hydrator";
import { IntelligencePreviewBanner } from "@/components/intelligence/intelligence-preview-banner";

// Note: the graph view is intentionally NOT a tab. It's a spatial lens reached
// from entity records ("See in graph view" on threat-groups, clusters, etc.),
// per docs/decisions.md §5. Keeping it in the nav would invite analysts to
// graph-first; we want them record-first.
const TABS = [
  { href: "/intelligence/threat-groups", label: "Threat Actors" },
  { href: "/intelligence/vulnerabilities", label: "Vulnerabilities" },
  { href: "/intelligence/clusters", label: "Clusters" },
  { href: "/intelligence/sources", label: "Sources" },
  { href: "/intelligence/requirements", label: "Intelligence requirements" },
];

export default function IntelligenceLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="w-full min-w-0 space-y-8">
      <header className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
          <span>Intelligence</span>
          <TooltipInfo>
            Who&apos;s behind the activity, what patterns the indicators form, where your data
            comes from, and what your team is tasked to track. Reference material — not a queue.
          </TooltipInfo>
        </div>
        <h1 className="text-[28px] leading-[1.1] font-medium tracking-[-0.02em] text-[#D6D8D8]">
          The context behind your indicators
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
                "border-b-2 px-3 py-2.5 text-[15px] transition-colors -mb-px",
                active
                  ? "border-[#D6D8D8] text-[#D6D8D8]"
                  : "border-transparent text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
              )}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>

      <IntelligencePreviewHydrator />
      <IntelligencePreviewBanner />

      <div>{children}</div>
    </div>
  );
}
