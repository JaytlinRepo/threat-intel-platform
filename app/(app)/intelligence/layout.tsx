// Intelligence — reference and context. Threat groups (default), vulnerabilities,
// clusters, IRs. Investigative, not administrative.

"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import {
  APP_AREA_SHELL,
  APP_PAGE_TITLE,
  APP_SUBNAV,
  APP_SUBNAV_TAB,
  DASHBOARD_EYEBROW,
} from "@/components/dashboard/dashboard-typography";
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
  { href: "/intelligence/requirements", label: "Intelligence requirements" },
];

export default function IntelligenceLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div className={APP_AREA_SHELL}>
      <header className="space-y-1.5">
        <div className={cn("flex items-center gap-1.5", DASHBOARD_EYEBROW)}>
          <span>Intelligence</span>
          <TooltipInfo>
            Who&apos;s behind the activity, what patterns the indicators form, where your data
            comes from, and what your team is tasked to track. Reference material — not a queue.
          </TooltipInfo>
        </div>
        <h1 className={APP_PAGE_TITLE}>The context behind your indicators</h1>
      </header>

      <nav role="tablist" className={APP_SUBNAV}>
        {TABS.map((t) => {
          const active = pathname === t.href || pathname.startsWith(`${t.href}/`);
          return (
            <Link
              key={t.href}
              href={t.href}
              role="tab"
              aria-selected={active}
              className={cn(
                APP_SUBNAV_TAB,
                active
                  ? "border-foreground text-foreground font-medium"
                  : "border-transparent text-foreground/70 hover:text-foreground"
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
