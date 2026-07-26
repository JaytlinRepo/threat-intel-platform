/**
 * Brand surface tokens shared by Landing, Lookup, and Enterprise work UI.
 * Dial intensity down on dense operational surfaces — never copy marketing
 * hero type or ParticleGlobe into the authenticated app.
 */

import { cn } from "@/lib/utils";

/**
 * The magenta→cyan brand wash as a Tailwind arbitrary background — the docs-header
 * pink brought inside a card. Kept in sync with `BRAND_CARD_WASH_STYLE`.
 */
export const BRAND_CARD_WASH_BG_CLASS =
  "bg-[radial-gradient(120%_100%_at_50%_0%,hsl(var(--brand-magenta)/0.10),hsl(var(--brand-cyan)/0.05)_46%,transparent_78%)]";

/** Soft work-surface panel (account cards, profile sections, search shells). */
export const BRAND_PANEL_CLASS =
  "rounded-2xl border border-foreground/[0.08] bg-[radial-gradient(120%_100%_at_50%_0%,hsl(var(--brand-magenta)/0.10),hsl(var(--brand-cyan)/0.05)_46%,transparent_78%)] shadow-[0_10px_30px_-20px_hsl(var(--brand-magenta)/0.3)]";

/**
 * Quieter panel for dense dashboards / triage rows — same border + wash, lighter
 * shadow so charts and queues stay calm.
 */
export const BRAND_PANEL_SOFT_CLASS =
  "rounded-2xl border border-foreground/[0.08] bg-[radial-gradient(120%_100%_at_50%_0%,hsl(var(--brand-magenta)/0.10),hsl(var(--brand-cyan)/0.05)_46%,transparent_78%)] shadow-[0_10px_28px_-22px_hsl(var(--brand-magenta)/0.18)]";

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
 * The same magenta→cyan wash tuned to sit *inside* a card — pink glows at the
 * top edge and fades to the base surface. Layered over `--card` so the card
 * stays legible on any page. Pair with `BRAND_WASH_CARD_CLASS`.
 */
export const BRAND_CARD_WASH_STYLE = {
  backgroundImage:
    "radial-gradient(120% 100% at 50% 0%, hsl(var(--brand-magenta) / 0.10), hsl(var(--brand-cyan) / 0.05) 46%, transparent 78%)",
} as const;

/** Complete pink-washed card token (border + wash bg + shadow). Pure className. */
export const BRAND_WASH_CARD_CLASS = cn(
  "rounded-2xl border border-foreground/[0.08]",
  BRAND_CARD_WASH_BG_CLASS,
  "shadow-[0_10px_30px_-20px_hsl(var(--brand-magenta)/0.3)]"
);

/**
 * Pink-washed card — the docs-header wash brought inside a card surface.
 * Structural fill, so it reads as a soft brand-tinted panel rather than gray.
 */
export function BrandWashCard({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={cn(BRAND_WASH_CARD_CLASS, className)}>{children}</div>;
}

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
