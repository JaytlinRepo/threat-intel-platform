/**
 * Brand surface tokens shared by Landing, Lookup, and Enterprise work UI.
 * Dial intensity down on dense operational surfaces — never copy marketing
 * hero type or ParticleGlobe into the authenticated app.
 */

import { cn } from "@/lib/utils";

/** Soft work-surface panel (account cards, profile sections, search shells). */
export const BRAND_PANEL_CLASS =
  "rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent shadow-[0_10px_30px_-20px_hsl(var(--brand-magenta)/0.3)]";

/**
 * Quieter panel for dense dashboards / triage rows — same border + fade, lighter
 * shadow so charts and queues stay calm.
 */
export const BRAND_PANEL_SOFT_CLASS =
  "rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent shadow-[0_10px_28px_-22px_hsl(var(--brand-magenta)/0.18)]";

export function brandPanelClass(...extra: Array<string | false | null | undefined>): string {
  return cn(BRAND_PANEL_CLASS, ...extra);
}

export function brandPanelSoftClass(...extra: Array<string | false | null | undefined>): string {
  return cn(BRAND_PANEL_SOFT_CLASS, ...extra);
}

/** CSS for the magenta→cyan radial wash used behind Landing / Lookup / Enterprise. */
export const BRAND_AMBIENT_WASH_STYLE = {
  background:
    "radial-gradient(72% 100% at 50% 0%, hsl(var(--brand-magenta) / 0.10), hsl(var(--brand-cyan) / 0.06) 45%, transparent 74%)",
} as const;

/**
 * Ambient brand wash — Landing identity dialed down for work surfaces.
 * Sit behind chrome; parent should be `relative`.
 */
export function BrandAmbientWash({
  className,
  heightClassName = "h-[360px]",
}: {
  className?: string;
  heightClassName?: string;
}) {
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-x-0 top-0 -z-10",
        heightClassName,
        className
      )}
      style={BRAND_AMBIENT_WASH_STYLE}
    />
  );
}
